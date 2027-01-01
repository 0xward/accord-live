import { NextResponse } from "next/server";
import { z } from "zod";
import {
  auditNegotiationDecisions,
  extractAndTranslateTurn,
  resolveApiKey,
} from "@/lib/gemini";
import { sanitizeClientError } from "@/lib/key-pool";
import { enforcePublicRateLimit } from "@/lib/rate-limit";
import type {
  BilingualTerm,
  ReferenceDocument,
  TelemetryEntry,
  Utterance,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const ProcessTurnSchema = z.object({
  side: z.enum(["A", "B"]),
  dealTitle: z.string().min(1).max(160).optional().default("Bilateral Deal"),
  partyALang: z.string().min(2).max(16),
  partyBLang: z.string().min(2).max(16),
  partyAName: z.string().min(1).max(80),
  partyBName: z.string().min(1).max(80),
  utteranceText: z.string().min(1).max(2000),
  existingTranslatedText: z.string().max(2000).optional(),
  mode: z.enum(["live-voice", "rehearsal", "typed", "counter-offer"]).default("typed"),
  synthesizeAudio: z.boolean().optional().default(true),
  priorUtterances: z.array(z.any()).max(40).default([]),
  existingTerms: z.array(z.any()).max(20).default([]),
  referenceDocument: z.any().nullable().optional(),
});

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, 1);
  if (limited) return limited;

  const apiKey = resolveApiKey(request.headers.get("x-gemini-api-key"));
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "No Gemini API key is configured. Add GEMINI_API_KEY on the server or connect your key in API Settings.",
      },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = ProcessTurnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid turn payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const sourceLang = data.side === "A" ? data.partyALang : data.partyBLang;
  const targetLang = data.side === "A" ? data.partyBLang : data.partyALang;
  const utteranceId = `utt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const timestamp = new Date().toISOString();

  const priorUtterances = data.priorUtterances as Utterance[];
  const existingTerms = data.existingTerms as BilingualTerm[];
  const referenceDocument = (data.referenceDocument as ReferenceDocument | null) ?? null;
  const telemetry: TelemetryEntry[] = [];

  try {
    // Stage 1: Fast Bilingual Accord Compiler + Spoken-vs-Document Contradiction Check (gemini-3.5-flash-lite)
    const compiled = await extractAndTranslateTurn({
      apiKey,
      partyALang: data.partyALang,
      partyBLang: data.partyBLang,
      partyAName: data.partyAName,
      partyBName: data.partyBName,
      side: data.side,
      utteranceText: data.utteranceText,
      existingTranslatedText: data.existingTranslatedText,
      utteranceId,
      priorUtterances,
      existingTerms,
      referenceDocument,
    });

    const contradictionCount = compiled.terms.filter(
      (t) => Boolean(t.guard?.documentContradiction),
    ).length;

    telemetry.push({
      id: `tel-compile-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "accord-compiler",
      model: compiled.model,
      latencyMs: compiled.latencyMs,
      detail: `Compiled ${compiled.terms.length} bilingual clauses${
        contradictionCount > 0 ? ` · ${contradictionCount} Spoken-vs-Document conflict(s)` : ""
      }`,
    });

    const newUtterance: Utterance = {
      id: utteranceId,
      side: data.side,
      sourceLang,
      targetLang,
      originalText: data.utteranceText,
      translatedText: compiled.translatedText,
      timestamp,
      mode: data.mode,
    };

    const allUtterances = [...priorUtterances, newUtterance];

    // Stage 2: Calibrated Decision API (gemini-decision-2, ~0.4s, 0 output tokens)
    const audit = await auditNegotiationDecisions({
      apiKey,
      partyALang: data.partyALang,
      partyBLang: data.partyBLang,
      utterances: allUtterances,
      terms: compiled.terms,
      referenceDocument,
    });

    telemetry.push({
      id: `tel-audit-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "decision-guard",
      model: audit.model,
      latencyMs: audit.latencyMs,
      detail: `Evaluated 7 calibrated criteria · Risk ${Math.round(audit.overallRisk * 100)}% (${audit.outputTokens} out tok)`,
    });

    // Calibrate each Dispute Guard alert with Decision API probabilities
    const docConflictSignal = audit.signals.find((s) => s.key === "document_contradiction");
    const semanticSignal = audit.signals.find((s) => s.key === "semantic_drift");

    const calibratedTerms = compiled.terms.map((term) => {
      if (!term.guard) return term;
      const calibratedProb = Math.max(
        term.guard.documentContradiction ? docConflictSignal?.probability ?? 0 : 0,
        semanticSignal?.probability ?? 0,
        audit.overallRisk,
      );
      return {
        ...term,
        guard: {
          ...term.guard,
          riskProbability: Number(calibratedProb.toFixed(2)),
          confidence: Number(
            Math.max(
              docConflictSignal?.confidence ?? 0.75,
              audit.readinessConfidence,
            ).toFixed(2),
          ),
        },
      };
    });

    const hasActiveDisputes = calibratedTerms.some(
      (t) => t.status === "disputed" && t.guard && !t.guard.resolvedOptionId,
    );

    return NextResponse.json({
      utterance: newUtterance,
      terms: calibratedTerms,
      audit,
      exposure: hasActiveDisputes ? undefined : null,
      needsEnrichment: {
        exposure: hasActiveDisputes,
        audio: data.synthesizeAudio && data.mode !== "live-voice",
      },
      telemetry,
    });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeClientError(err, "Failed to process negotiation turn.") },
      { status: 502 },
    );
  }
}
