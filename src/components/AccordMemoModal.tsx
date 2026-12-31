"use client";

import { useState } from "react";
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
    `| Clause | ${params.partyALangLabel} (Party A) | ${params.partyBLangLabel} (Party B) | Status |`,
    "|---|---|---|---|",
    ...params.terms.map(
      (term, idx) =>
        `| §${String(idx + 1).padStart(2, "0")} ${term.category} | **${term.titleA}:** ${term.valueA} | **${term.titleB}:** ${term.valueB} | ${term.status.toUpperCase()} |`,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#151412]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Verified Bilingual Accord Memo"
    >
      <div className="print-sheet relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden border border-[var(--rule-strong)] bg-[var(--paper-sheet)] text-[var(--ink)] shadow-[0_32px_90px_rgba(21,20,18,0.28)]">
        {/* Document Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--rule-strong)] px-8 py-6">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--forest)]">
              Verified Bilingual Memorandum of Accord
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-normal tracking-tight text-[var(--ink)]">
              {title}
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Between <strong className="font-medium text-[var(--ink)]">{partyAName}</strong> ({partyALangLabel}) and{" "}
              <strong className="font-medium text-[var(--ink)]">{partyBName}</strong> ({partyBLangLabel})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="no-print font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)] underline-offset-4 hover:text-[var(--ink)] hover:underline"
          >
            Close [Esc]
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-8 py-6">
          {/* Risk Ledger Row */}
          <div className="grid grid-cols-3 divide-x divide-[var(--rule)] border-y border-[var(--rule)] py-4">
            <div className="pr-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                Calibrated Drift Risk
              </p>
              <p className="mt-1 font-mono text-xl tabular">
                <span className="text-[var(--vermilion)]">{Math.round(effectivePeak * 100)}%</span>
                <span className="mx-2 text-[var(--ink-faint)]">→</span>
                <span className="font-semibold text-[var(--forest)]">
                  {Math.round(residualRisk * 100)}%
                </span>
              </p>
            </div>
            <div className="px-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                Traps Intercepted
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-[var(--ink)] tabular">
                {resolvedCount} resolved
                {unresolvedCount > 0 && (
                  <span className="ml-2 text-xs font-normal text-[var(--vermilion)]">
                    ({unresolvedCount} open)
                  </span>
                )}
              </p>
            </div>
            <div className="pl-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                Deal Readiness
              </p>
              <p className="mt-1 font-serif text-lg text-[var(--ink)]">
                {audit ? `${audit.readinessScore}/5 — ${audit.readinessLabel}` : "Draft"}
              </p>
            </div>
          </div>

          {/* Bilingual Clauses Table */}
          <div>
            <div className="grid grid-cols-2 border-b border-[var(--rule-strong)] pb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-faint)]">
              <span>{partyALangLabel} · Party A Text</span>
              <span className="pl-6">{partyBLangLabel} · Party B Text</span>
            </div>
            <div className="divide-y divide-[var(--rule)]">
              {terms.map((term, idx) => (
                <div key={term.id} className="grid gap-4 py-4 sm:grid-cols-2">
                  <div className="pr-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-[11px] text-[var(--ink-faint)] tabular">
                        §{String(idx + 1).padStart(2, "0")}
                      </span>
                      <p className="font-serif text-base font-medium text-[var(--ink)]">
                        {term.titleA}
                      </p>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                      {term.valueA}
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-[var(--rule)] sm:pl-6">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-serif text-base font-medium text-[var(--ink)]">
                        {term.titleB}
                      </p>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                          term.status === "locked"
                            ? "text-[var(--forest)]"
                            : term.status === "disputed"
                              ? "text-[var(--vermilion)]"
                              : "text-[var(--ink-faint)]"
                        }`}
                      >
                        {term.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                      {term.valueB}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {archiveError && (
            <div
              role="alert"
              className="border-l-2 border-[var(--vermilion)] bg-[var(--paper-redline)] px-4 py-3 text-xs text-[var(--vermilion)]"
            >
              {archiveError}
            </div>
          )}

          {authFallbackUrl && (
            <div className="border-l-2 border-[var(--ink)] bg-[var(--paper-tint)] px-4 py-3 text-xs text-[var(--ink)]">
              Sign-in popups can be blocked inside embedded previews.{" "}
              <a
                href={authFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline underline-offset-4"
              >
                Open in Browser to Sign In ↗
              </a>
            </div>
          )}
        </div>

        {/* Document Footer Actions */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule-strong)] bg-[var(--paper-tint)] px-8 py-4">
          <div className="flex flex-wrap items-center gap-5 font-mono text-xs">
            <button
              type="button"
              onClick={handleCopy}
              className="text-[var(--ink)] underline decoration-[var(--rule-strong)] underline-offset-4 hover:decoration-[var(--ink)]"
            >
              {copied ? "Copied Markdown ✓" : "Copy Markdown"}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="text-[var(--ink)] underline decoration-[var(--rule-strong)] underline-offset-4 hover:decoration-[var(--ink)]"
            >
              Download .md
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="text-[var(--ink)] underline decoration-[var(--rule-strong)] underline-offset-4 hover:decoration-[var(--ink)]"
            >
              Print / Save PDF
            </button>
          </div>

          <button
            type="button"
            disabled={savingToArchive || Boolean(savedAccordId)}
            onClick={onSaveArchive}
            className="bg-[var(--ink)] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.12em] text-[var(--paper-sheet)] transition hover:bg-[#2c2a26] disabled:opacity-55"
          >
            {savedAccordId
              ? "Archived ✓"
              : savingToArchive
                ? "Archiving…"
                : "Sign in with Google & Archive"}
          </button>
        </div>
      </div>
    </div>
  );
}
