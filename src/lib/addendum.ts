import type { BilingualTerm, ReferenceDocument } from "./types";

export const CONFIRMATION_AID_NOTICE =
  "Commercial Confirmation Aid: AccordLive records bilingual negotiation alignments and flags document discrepancies for human review. It is not formal legal counsel; both parties should review and sign before releasing funds or shipping goods.";

export function formatMoney(amount: number, currency = "USD"): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCurrency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("en-US")}`;
  }
}

export interface CanonicalSealParams {
  title: string;
  lotCode?: string;
  partyAName: string;
  partyBName: string;
  partyALangLabel: string;
  partyBLangLabel: string;
  referenceDocument: ReferenceDocument | null;
  peakRisk: number;
  residualRisk: number;
  protectedAmount: number;
  terms: BilingualTerm[];
}

export function buildCanonicalSealPayload(params: CanonicalSealParams): string {
  return JSON.stringify({
    title: params.title,
    lotCode: params.lotCode ?? null,
    partyAName: params.partyAName,
    partyBName: params.partyBName,
    partyALangLabel: params.partyALangLabel,
    partyBLangLabel: params.partyBLangLabel,
    referenceDocument: params.referenceDocument
      ? {
          fileName: params.referenceDocument.fileName,
          declaredDealValue: params.referenceDocument.declaredDealValue,
          currency: params.referenceDocument.currency,
        }
      : null,
    peakRisk: Number(params.peakRisk.toFixed(3)),
    residualRisk: Number(params.residualRisk.toFixed(3)),
    protectedAmount: Math.round(params.protectedAmount),
    terms: params.terms.map((t) => ({
      id: t.id,
      category: t.category,
      titleA: t.titleA,
      valueA: t.valueA,
      titleB: t.titleB,
      valueB: t.valueB,
      status: t.status,
      resolvedOptionId: t.guard?.resolvedOptionId ?? null,
      documentSection: t.guard?.documentContradiction?.section ?? null,
    })),
  });
}

export async function computeSha256Seal(
  canonicalPayload: string,
  isoTimestamp: string,
): Promise<string> {
  const encoded = new TextEncoder().encode(
    `${canonicalPayload}|${isoTimestamp.slice(0, 16)}`,
  );
  const digestBuffer = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function buildBilingualMarkdown(params: {
  title: string;
  lotCode?: string;
  origin?: string;
  partyAName: string;
  partyBName: string;
  partyALangLabel: string;
  partyBLangLabel: string;
  referenceDocument: ReferenceDocument | null;
  terms: BilingualTerm[];
  peakRisk: number;
  residualRisk: number;
  protectedAmount: number;
  currency: string;
  sha256Seal: string;
  sealedAt: string;
}): string {
  const caughtCount = params.terms.filter((t) => Boolean(t.guard)).length;
  const conflicts = params.terms.filter((t) => Boolean(t.guard?.documentContradiction));

  const lines = [
    `# Tamper-Evident Bilateral Confirmation Addendum — ${params.title}`,
    "",
    ...(params.lotCode
      ? [`- **Export Lot / Reference:** ${params.lotCode}${params.origin ? ` (${params.origin})` : ""}`]
      : []),
    `- **Party A (${params.partyALangLabel}):** ${params.partyAName}`,
    `- **Party B (${params.partyBLangLabel}):** ${params.partyBName}`,
    ...(params.referenceDocument
      ? [
          `- **Attached Pro-Forma / Spec:** ${params.referenceDocument.fileName} (${params.referenceDocument.documentType}, ${formatMoney(params.referenceDocument.declaredDealValue, params.referenceDocument.currency)})`,
        ]
      : []),
    `- **Calibrated Drift Risk:** ${Math.round(params.peakRisk * 100)}% peak → ${Math.round(params.residualRisk * 100)}% residual`,
    `- **Financial Exposure Protected:** ${formatMoney(params.protectedAmount, params.currency)}`,
    `- **Ambiguities Caught & Addressed:** ${caughtCount}`,
    `- **SHA-256 Verification Seal:** \`${params.sha256Seal || "pending"}\``,
    `- **Sealed At (UTC):** ${params.sealedAt}`,
    "",
    "## Agreed Bilingual Terms",
    "",
    `| Clause | ${params.partyALangLabel} (Party A) | ${params.partyBLangLabel} (Party B) | Status |`,
    "|---|---|---|---|",
    ...params.terms.map(
      (term, idx) =>
        `| §${String(idx + 1).padStart(2, "0")} ${term.category} | **${term.titleA}:** ${term.valueA} | **${term.titleB}:** ${term.valueB} | ${term.status.toUpperCase()} |`,
    ),
    "",
  ];

  if (conflicts.length > 0) {
    lines.push("## Spoken-vs-Document Conflict Resolution Log", "");
    for (const term of conflicts) {
      const c = term.guard?.documentContradiction;
      if (!c) continue;
      lines.push(
        `- **${c.documentName} (${c.section})**: Written document stated *"${c.documentExcerpt}"* vs. spoken claim *"${c.spokenClaim}"*. **Variance:** ${c.conflictSummary} **Final Locked Clause (${params.partyBLangLabel}):** ${term.valueB}`,
      );
    }
    lines.push("");
  }

  lines.push("## Ambiguities Intercepted by Dispute Guard", "");

  const guarded = params.terms.filter((t) => Boolean(t.guard));
  if (guarded.length === 0) {
    lines.push("No high-risk translation ambiguities remained unresolved.");
  } else {
    for (const term of guarded) {
      lines.push(
        `- **${term.guard?.headlineB}** (*${term.guard?.headlineA}*): ${
          term.guard?.resolvedOptionId ? "Resolved & locked" : "Pending confirmation"
        } — Final (${params.partyBLangLabel}): ${term.valueB} | Final (${params.partyALangLabel}): ${term.valueA}`,
      );
    }
  }

  lines.push(
    "",
    "## Bilateral Confirmation Signatures",
    "",
    `- **Party A (${params.partyAName} — ${params.partyALangLabel}):** ___________________________  Date: _______________`,
    `- **Party B (${params.partyBName} — ${params.partyBLangLabel}):** ___________________________  Date: _______________`,
    "",
    `> *${CONFIRMATION_AID_NOTICE}*`,
  );

  return lines.join("\n");
}
