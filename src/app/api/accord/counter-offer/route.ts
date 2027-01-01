import { NextResponse } from "next/server";
import { z } from "zod";
import { generateDiplomaticCounterOffer, resolveApiKey } from "@/lib/gemini";
import { sanitizeClientError } from "@/lib/key-pool";
import { enforcePublicRateLimit } from "@/lib/rate-limit";
import type { BilingualTerm, FinancialExposure } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const CounterOfferSchema = z.object({
  partyALang: z.string().min(2).max(16),
  partyBLang: z.string().min(2).max(16),
  partyAName: z.string().min(1).max(80),
  partyBName: z.string().min(1).max(80),
  term: z
    .object({
      titleB: z.string().min(1).max(200),
      valueA: z.string().max(1000),
      valueB: z.string().max(1000),
    })
    .passthrough(),
  stance: z.enum(["protect-margin", "split-cost", "inclusive-upgrade"]),
  exposure: z.any().optional(),
  synthesizeAudio: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, 2);
  if (limited) return limited;

  const apiKey = resolveApiKey(request.headers.get("x-gemini-api-key"));
  if (!apiKey) {
    return NextResponse.json(
      { error: "Connect a Gemini API key to draft a diplomatic counter-offer." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = CounterOfferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid counter-offer payload." }, { status: 400 });
  }

  try {
    const draft = await generateDiplomaticCounterOffer({
      apiKey,
      partyALang: parsed.data.partyALang,
      partyBLang: parsed.data.partyBLang,
      partyAName: parsed.data.partyAName,
      partyBName: parsed.data.partyBName,
      term: parsed.data.term as unknown as BilingualTerm,
      stance: parsed.data.stance,
      exposure: (parsed.data.exposure as FinancialExposure | null) ?? null,
      synthesizeAudio: parsed.data.synthesizeAudio,
    });

    return NextResponse.json({
      draft,
      telemetry: {
        id: `tel-counter-${Date.now()}`,
        timestamp: new Date().toISOString(),
        stage: "counter-offer",
        model: draft.model,
        latencyMs: draft.latencyMs,
        detail: `Drafted & voiced "${draft.stanceLabel}" diplomatic counter-offer`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeClientError(err, "Failed to generate diplomatic counter-offer.") },
      { status: 502 },
    );
  }
}
