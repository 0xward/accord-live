import { NextResponse } from "next/server";
import { z } from "zod";
import {
  auditNegotiationDecisions,
  calculateFinancialExposure,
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

const ResolveSchema = z.object({
  termId: z.string().min(1).max(120),
  optionId: z.string().min(1).max(120),
  customValueA: z.string().max(800).optional(),
  customValueB: z.string().max(800).optional(),
  dealTitle: z.string().max(160).optional().default("Bilateral Deal"),
  partyALang: z.string().min(2).max(16),
  partyBLang: z.string().min(2).max(16),
  utterances: z.array(z.any()).max(40).default([]),
  terms: z.array(z.any()).max(20),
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
  const referenceDocument = (data.referenceDocument as ReferenceDocument | null) ?? null;

  const updatedTerms = terms.map((term) => {
    if (term.id !== data.termId || !term.guard) return term;

    if (data.customValueA && data.customValueB) {
      return {
        ...term,
        valueA: data.customValueA,
        valueB: data.customValueB,
        status: "locked" as const,
        guard: {
          ...term.guard,
          resolvedOptionId: data.optionId,
          resolvedAt: new Date().toISOString(),
        },
      };
    }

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
    const [audit, exposure] = await Promise.all([
      auditNegotiationDecisions({
        apiKey,
        partyALang: data.partyALang,
        partyBLang: data.partyBLang,
        utterances,
        terms: updatedTerms,
        referenceDocument,
      }),
      Promise.race([
        calculateFinancialExposure({
          apiKey,
          dealTitle: data.dealTitle,
          terms: updatedTerms,
          referenceDocument,
        }).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 7_500)),
      ]),
    ]);

    const telemetry: TelemetryEntry = {
      id: `tel-resolve-${Date.now()}`,
      timestamp: new Date().toISOString(),
      stage: "decision-guard",
      model: audit.model,
      latencyMs: audit.latencyMs,
      detail: `Re-verified after resolution · Residual Risk ${Math.round(audit.overallRisk * 100)}%`,
    };

    return NextResponse.json({
      terms: updatedTerms,
      audit,
      exposure,
      telemetry,
    });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeClientError(err, "Failed to re-audit resolved accord.") },
      { status: 502 },
    );
  }
}
