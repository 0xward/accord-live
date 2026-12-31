import { NextResponse } from "next/server";
import { z } from "zod";
import {
  auditNegotiationDecisions,
  extractAndTranslateTurn,
  resolveApiKey,
  synthesizeSpeechTurn,
} from "@/lib/gemini";
import type { BilingualTerm, TelemetryEntry, Utterance } from "@/lib/types";

export const runtime = "nodejs";

const ProcessTurnSchema = z.object({
  side: z.enum(["A", "B"]),
  partyALang: z.string().min(2).max(16),
  partyBLang: z.string().min(2).max(16),
  partyAName: z.string().min(1).max(80),
  partyBName: z.string().min(1).max(80),
  utteranceText: z.string().min(1).max(2000),
  existingTranslatedText: z.string().max(2000).optional(),
  mode: z.enum(["live-voice", "rehearsal", "typed"]).default("typed"),
  synthesizeAudio: z.boolean().optional().default(true),
  priorUtterances: z.array(z.any()).max(40).default([]),
  existingTerms: z.array(z.any()).max(20).default([]),
});

export async function POST(request: Request) {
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
  const telemetry: TelemetryEntry[] = [];

  try {
    // Stage 1: Bilingual Accord Compiler (gemini-helium via Interactions API)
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
    });

    telemetry.push({
      id: `tel-compile-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "accord-compiler",
      model: compiled.model,
      latencyMs: compiled.latencyMs,
      detail: `Compiled ${compiled.terms.length} bilingual terms`,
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

    // Stage 2 (parallel): Calibrated Misunderstanding Guard (gemini-decision-2) + optional translated voice synthesis
    const [audit, tts] = await Promise.all([
      auditNegotiationDecisions({
        apiKey,
        partyALang: data.partyALang,
        partyBLang: data.partyBLang,
        utterances: allUtterances,
        terms: compiled.terms,
      }),
      data.synthesizeAudio && data.mode !== "live-voice"
        ? synthesizeSpeechTurn({
            apiKey,
            text: compiled.translatedText,
            languageCode: targetLang,
            side: data.side,
          })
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

    // Calibrate each Dispute Guard alert with the Decision API's real probabilities
    const signalByCategory: Record<string, { probability: number; confidence: number }> = {
      delivery: audit.signals.find((s) => s.key === "delivery_incoterm_risk") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
      payment: audit.signals.find((s) => s.key === "payment_refund_risk") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
      timeline: audit.signals.find((s) => s.key === "timeline_mismatch") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
      scope: audit.signals.find((s) => s.key === "hidden_cost_scope_trap") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
      warranty: audit.signals.find((s) => s.key === "hidden_cost_scope_trap") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
      price: audit.signals.find((s) => s.key === "payment_refund_risk") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
      quantity: audit.signals.find((s) => s.key === "semantic_drift") ?? {
        probability: audit.overallRisk,
        confidence: audit.readinessConfidence,
      },
    };

    const calibratedTerms = compiled.terms.map((term) => {
      if (!term.guard) return term;
      const matched = signalByCategory[term.category];
      const semanticSignal = audit.signals.find((s) => s.key === "semantic_drift");
      const calibratedProb = Math.max(
        matched?.probability ?? 0,
        semanticSignal?.probability ?? 0,
        audit.overallRisk,
      );
      return {
        ...term,
        guard: {
          ...term.guard,
          riskProbability: Number(calibratedProb.toFixed(2)),
          confidence: Number(
            Math.max(matched?.confidence ?? 0.75, audit.readinessConfidence).toFixed(2),
          ),
        },
      };
    });

    return NextResponse.json({
      utterance: newUtterance,
      terms: calibratedTerms,
      audit,
      telemetry,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process negotiation turn.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
