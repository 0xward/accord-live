import { NextResponse } from "next/server";
import { z } from "zod";
import {
  calculateFinancialExposure,
  resolveApiKey,
  synthesizeSpeechTurn,
} from "@/lib/gemini";
import { enforcePublicRateLimit } from "@/lib/rate-limit";
import type {
  BilingualTerm,
  ReferenceDocument,
  TelemetryEntry,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const EnrichTurnSchema = z.object({
  utteranceId: z.string().min(1).max(120),
  side: z.enum(["A", "B"]),
  targetLang: z.string().min(2).max(16),
  translatedText: z.string().min(1).max(2000),
  dealTitle: z.string().min(1).max(160).optional().default("Bilateral Deal"),
  terms: z.array(z.any()).max(20).default([]),
  referenceDocument: z.any().nullable().optional(),
  computeExposure: z.boolean().optional().default(true),
  synthesizeAudio: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, 1);
  if (limited) return limited;

  const apiKey = resolveApiKey(request.headers.get("x-gemini-api-key"));
  if (!apiKey) {
    return NextResponse.json(
      { error: "No Gemini API key configured." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = EnrichTurnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid enrichment payload." }, { status: 400 });
  }

  const data = parsed.data;
  const terms = data.terms as BilingualTerm[];
  const referenceDocument = (data.referenceDocument as ReferenceDocument | null) ?? null;

  const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
    Promise.race([
      promise.catch(() => fallback),
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);

  const [exposure, tts] = await Promise.all([
    data.computeExposure
      ? withTimeout(
          calculateFinancialExposure({
            apiKey,
            dealTitle: data.dealTitle,
            terms,
            referenceDocument,
          }),
          14_000,
          null,
        )
      : Promise.resolve(null),
    data.synthesizeAudio
      ? withTimeout(
          synthesizeSpeechTurn({
            apiKey,
            text: data.translatedText,
            languageCode: data.targetLang,
            side: data.side,
          }),
          12_000,
          null,
        )
      : Promise.resolve(null),
  ]);

  const telemetry: TelemetryEntry[] = [];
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
    telemetry.push({
      id: `tel-tts-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "voice-synthesis",
      model: tts.model,
      latencyMs: tts.latencyMs,
      detail: `Synthesized ${data.targetLang.toUpperCase()} translated turn audio`,
    });
  }

  return NextResponse.json({
    utteranceId: data.utteranceId,
    exposure,
    audioBase64: tts?.audioBase64 ?? null,
    audioMimeType: tts?.mimeType ?? null,
    telemetry,
  });
}
