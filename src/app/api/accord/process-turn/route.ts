import { NextResponse } from "next/server";
import { z } from "zod";
import {
  auditNegotiationDecisions,
  calculateFinancialExposure,
  extractAndTranslateTurn,
  resolveApiKey,
  synthesizeSpeechTurn,
} from "@/lib/gemini";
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
  const limited = enforcePublicRateLimit(request, 2);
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
    // Stage 1: Bilingual Accord Compiler + Spoken-vs-Document Contradiction Check (gemini-helium)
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

    // Stage 2 (parallel): Calibrated Decision API (gemini-decision-2) + Live Financial Exposure (Google Search) + TTS
    // Guard optional secondary enrichments with strict timeouts so a slow search/TTS call never blocks the turn.
    const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
      Promise.race([
        promise.catch(() => fallback),
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
      ]);

    const [audit, exposure, tts] = await Promise.all([
      auditNegotiationDecisions({
        apiKey,
        partyALang: data.partyALang,
        partyBLang: data.partyBLang,
        utterances: allUtterances,
        terms: compiled.terms,
        referenceDocument,
      }),
      withTimeout(
        calculateFinancialExposure({
          apiKey,
          dealTitle: data.dealTitle,
          terms: compiled.terms,
          referenceDocument,
        }),
        12_000,
        null,
      ),
      data.synthesizeAudio && data.mode !== "live-voice"
        ? withTimeout(
            synthesizeSpeechTurn({
              apiKey,
              text: compiled.translatedText,
              languageCode: targetLang,
              side: data.side,
            }),
            8_000,
            null,
          )
        : Promise.resolve(null),
    ]);

    telemetry.push({
      id: `tel-audit-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "decision-guard",
      model: audit.model,
      latencyMs: audit.latencyMs,
      detail: `Evaluated 7 calibrated criteria · Risk ${Math.round(audit.overallRisk * 100)}% (${audit.outputTokens} out tok)`,
    });

    if (exposure) {
      telemetry.push({
        id: `tel-exp-${Date.now()}`,
        timestamp: new Date().toISOString(),
        stage: "financial-exposure",
        model: exposure.model,
        latencyMs: exposure.latencyMs,
        detail: `${exposure.currency} ${exposure.atRiskAmount.toLocaleString()} at risk (${exposure.percentOfDeal}% of deal)${
          exposure.groundedWithSearch ? " · Google Search grounded" : ""
        }`,
      });
    }

    if (tts) {
      newUtterance.audioBase64 = tts.audioBase64;
      newUtterance.audioMimeType = tts.mimeType;
      telemetry.push({
        id: `tel-tts-${Date.now()}`,
        timestamp: new Date().toISOString(),
        stage: "voice-synthesis",
        model: tts.model,
        latencyMs: tts.latencyMs,
        detail: `Synthesized ${targetLang.toUpperCase()} translated turn audio`,
      });
    }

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

    return NextResponse.json({
      utterance: newUtterance,
      terms: calibratedTerms,
      audit,
      exposure,
      telemetry,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process negotiation turn.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
