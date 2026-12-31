"use client";

import { useState } from "react";
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  ShieldCheck,
  X,
} from "lucide-react";
import type { BilingualTerm, CalibratedAudit } from "@/lib/types";

interface AccordMemoModalProps {
  open: boolean;
  title: string;
  partyAName: string;
  partyBName: string;
  partyALangLabel: string;
  partyBLangLabel: string;
  terms: BilingualTerm[];
  audit: CalibratedAudit | null;
  peakRisk: number;
  savingToArchive: boolean;
  savedAccordId: string | null;
  authFallbackUrl: string | null;
  archiveError: string | null;
  onClose: () => void;
  onSaveArchive: () => void;
}

export function buildBilingualMarkdown(params: {
  title: string;
  partyAName: string;
  partyBName: string;
  partyALangLabel: string;
  partyBLangLabel: string;
  terms: BilingualTerm[];
  peakRisk: number;
  residualRisk: number;
}): string {
  const caughtCount = params.terms.filter((t) => Boolean(t.guard)).length;
  const lines = [
    `# Verified Bilingual Accord — ${params.title}`,
    "",
    `- **Party A (${params.partyALangLabel}):** ${params.partyAName}`,
    `- **Party B (${params.partyBLangLabel}):** ${params.partyBName}`,
    `- **Calibrated Misunderstanding Risk:** ${Math.round(params.peakRisk * 100)}% peak → ${Math.round(params.residualRisk * 100)}% residual`,
    `- **Ambiguities Caught & Addressed:** ${caughtCount}`,
    `- **Verified At:** ${new Date().toISOString()}`,
    "",
    "## Agreed Bilingual Terms",
    "",
    `| Category | ${params.partyALangLabel} (Party A) | ${params.partyBLangLabel} (Party B) | Status |`,
    "|---|---|---|---|",
    ...params.terms.map(
      (term) =>
        `| ${term.category} | **${term.titleA}:** ${term.valueA} | **${term.titleB}:** ${term.valueB} | ${term.status.toUpperCase()} |`,
    ),
    "",
    "## Ambiguities Intercepted by Dispute Guard",
    "",
  ];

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

  return lines.join("\n");
}

export default function AccordMemoModal({
  open,
  title,
  partyAName,
  partyBName,
  partyALangLabel,
  partyBLangLabel,
  terms,
  audit,
  peakRisk,
  savingToArchive,
  savedAccordId,
  authFallbackUrl,
  archiveError,
  onClose,
  onSaveArchive,
}: AccordMemoModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const residualRisk = audit?.overallRisk ?? 0.08;
  const effectivePeak = Math.max(peakRisk, residualRisk);
  const resolvedCount = terms.filter((t) => Boolean(t.guard?.resolvedOptionId)).length;
  const unresolvedCount = terms.filter(
    (t) => t.status === "disputed" && !t.guard?.resolvedOptionId,
  ).length;

  const markdown = buildBilingualMarkdown({
    title,
    partyAName,
    partyBName,
    partyALangLabel,
    partyBLangLabel,
    terms,
    peakRisk: effectivePeak,
    residualRisk,
  });

  const handleCopy = async () => {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-accord.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Verified Bilingual Accord Memo"
    >
      <div className="print-sheet relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0F1319] text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-5">
          <div>
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Verified Bilingual Deal Memo
            </p>
            <h2 className="mt-1 font-serif text-2xl font-medium text-stone-50">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {partyAName} ({partyALangLabel}) ↔ {partyBName} ({partyBLangLabel})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="no-print rounded-full border border-white/10 p-2 text-zinc-400 transition hover:border-white/25 hover:text-white"
            aria-label="Close memo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Risk Reduction Strip */}
          <div className="grid gap-3 rounded-2xl border border-white/[0.08] bg-black/30 p-4 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                Calibrated Risk Shift
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-stone-100">
                <span className="text-amber-300">{Math.round(effectivePeak * 100)}%</span>
                <span className="mx-2 text-zinc-500">→</span>
                <span className="text-emerald-300">{Math.round(residualRisk * 100)}%</span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                Ambiguities Resolved
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-emerald-300">
                {resolvedCount}
                <span className="ml-1.5 text-xs font-normal text-zinc-400">
                  {unresolvedCount > 0 ? `(${unresolvedCount} pending)` : "all clear"}
                </span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                Deal Readiness
              </p>
              <p className="mt-1 text-base font-semibold text-stone-100">
                {audit ? `${audit.readinessScore} / 5 · ${audit.readinessLabel}` : "Draft"}
              </p>
            </div>
          </div>

          {/* Side-by-side bilingual clauses */}
          <div className="space-y-2.5">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.15em] text-zinc-400">
              Synchronized Bilingual Terms ({terms.length})
            </h3>
            {terms.map((term) => (
              <div
                key={term.id}
                className="grid gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:grid-cols-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300/80">
                      {partyALangLabel} · {term.category}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-stone-100">
                    {term.titleA}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {term.valueA}
                  </p>
                </div>
                <div className="border-t border-white/[0.06] pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-sky-300/80">
                      {partyBLangLabel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                        term.status === "locked"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : term.status === "disputed"
                            ? "bg-amber-500/15 text-amber-300"
                            : "bg-white/10 text-zinc-300"
                      }`}
                    >
                      {term.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-stone-100">
                    {term.titleB}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {term.valueB}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {archiveError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {archiveError}
            </div>
          )}

          {authFallbackUrl && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-950/30 px-4 py-3 text-xs text-amber-100">
              Sign-in popups can be blocked inside embedded previews.{" "}
              <a
                href={authFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                Open in Browser to Sign In
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-black/30 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-stone-100 transition hover:bg-white/[0.1]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied Markdown" : "Copy Markdown"}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-stone-100 transition hover:bg-white/[0.1]"
            >
              <Download className="h-3.5 w-3.5" />
              Download .md
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-stone-100 transition hover:bg-white/[0.1]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>

          <button
            type="button"
            disabled={savingToArchive || Boolean(savedAccordId)}
            onClick={onSaveArchive}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-semibold text-stone-950 transition hover:bg-emerald-300 disabled:opacity-65"
          >
            {savingToArchive ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : savedAccordId ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <CloudUpload className="h-3.5 w-3.5" />
            )}
            {savedAccordId
              ? "Saved to Archive"
              : savingToArchive
                ? "Saving..."
                : "Sign in & Save to Archive"}
          </button>
        </div>
      </div>
    </div>
  );
}
