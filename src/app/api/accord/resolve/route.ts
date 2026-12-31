import { NextResponse } from "next/server";
import { z } from "zod";
import { auditNegotiationDecisions, resolveApiKey } from "@/lib/gemini";
import type { BilingualTerm, TelemetryEntry, Utterance } from "@/lib/types";

export const runtime = "nodejs";

const ResolveSchema = z.object({
  termId: z.string().min(1).max(120),
  optionId: z.string().min(1).max(120),
  partyALang: z.string().min(2).max(16),
  partyBLang: z.string().min(2).max(16),
  utterances: z.array(z.any()).max(40).default([]),
  terms: z.array(z.any()).max(20),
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

  const parsed = ResolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid resolution payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const terms = data.terms as BilingualTerm[];
  const utterances = data.utterances as Utterance[];

  const updatedTerms = terms.map((term) => {
    if (term.id !== data.termId || !term.guard) return term;
    const chosen = term.guard.options.find((opt) => opt.id === data.optionId);
    if (!chosen) return term;

    return {
      ...term,
      valueA: chosen.bindingDetailA,
      valueB: chosen.bindingDetailB,
      status: "locked" as const,
      guard: {
        ...term.guard,
        resolvedOptionId: chosen.id,
        resolvedAt: new Date().toISOString(),
      },
    };
  });

  try {
    // Re-run gemini-decision-2 at runtime to mathematically verify risk drop after clarification
    const audit = await auditNegotiationDecisions({
      apiKey,
      partyALang: data.partyALang,
      partyBLang: data.partyBLang,
      utterances,
      terms: updatedTerms,
    });

    const telemetry: TelemetryEntry = {
      id: `tel-resolve-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "decision-guard",
      model: audit.model,
      latencyMs: audit.latencyMs,
      detail: `Re-verified after guard resolution · Residual Risk ${Math.round(audit.overallRisk * 100)}%`,
    };

    return NextResponse.json({
      terms: updatedTerms,
      audit,
      telemetry,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to re-audit resolved accord.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
