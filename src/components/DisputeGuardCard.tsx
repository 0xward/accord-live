"use client";

import type { BilingualTerm } from "@/lib/types";

interface DisputeGuardCardProps {
  term: BilingualTerm;
  clauseIndex: number;
  partyALangLabel: string;
  partyBLangLabel: string;
  resolvingOptionId: string | null;
  onResolve: (termId: string, optionId: string) => void;
}

export default function DisputeGuardCard({
  term,
  clauseIndex,
  partyALangLabel,
  partyBLangLabel,
  resolvingOptionId,
  onResolve,
}: DisputeGuardCardProps) {
  const guard = term.guard;
  if (!guard) return null;

  const isResolved = Boolean(guard.resolvedOptionId);
  const riskPct = Math.round(guard.riskProbability * 100);
  const confPct = Math.round(guard.confidence * 100);
  const clauseNum = String(clauseIndex + 1).padStart(2, "0");

  return (
    <article
      className={`clause-enter border-b border-[var(--rule)] py-6 transition-colors ${
        isResolved
          ? "bg-[var(--paper-verified)]/60"
          : "border-l-2 border-l-[var(--vermilion)] bg-[var(--paper-redline)] pl-5 pr-4"
      }`}
    >
      {/* Redline stamp header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-xs text-[var(--ink-faint)] tabular">
            §{clauseNum}
          </span>
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--vermilion)]">
            {isResolved ? "Ambiguity Resolved" : "Redline Intercept · Ambiguity Caught"}
          </span>
        </div>

        <div className="flex items-baseline gap-3 font-mono text-[11px] tabular">
          <span className="font-semibold text-[var(--vermilion)]">
            P(drift) = {riskPct}%
          </span>
          <span className="text-[var(--ink-faint)]">conf {confPct}%</span>
        </div>
      </div>

      {/* Bilingual Drift Explanation */}
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
            {partyALangLabel} · {term.category}
          </p>
          <h3 className="mt-1 font-serif text-lg font-medium leading-snug text-[var(--ink)]">
            {guard.headlineA}
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-muted)]">
            {guard.whyA}
          </p>
        </div>

        <div className="border-t border-[var(--rule)] pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
            {partyBLangLabel} · {term.category}
          </p>
          <h3 className="mt-1 font-serif text-lg font-medium leading-snug text-[var(--ink)]">
            {guard.headlineB}
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-muted)]">
            {guard.whyB}
          </p>
        </div>
      </div>

      {/* Concrete Resolution Rows */}
      {!isResolved && guard.options.length > 0 && (
        <div className="mt-5 border-t border-[rgba(191,52,29,0.2)] pt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--vermilion)]">
            Select the binding interpretation both parties agree to lock
          </p>
          <div className="mt-3 divide-y divide-[var(--rule)] border-y border-[var(--rule)] bg-[var(--paper-sheet)]">
            {guard.options.map((option, idx) => {
              const letter = idx === 0 ? "A" : "B";
              const busy = resolvingOptionId === `${term.id}:${option.id}`;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={Boolean(resolvingOptionId)}
                  onClick={() => onResolve(term.id, option.id)}
                  className="group grid w-full grid-cols-[28px_1fr_auto] items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--paper-tint)] disabled:opacity-55"
                >
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink-faint)] group-hover:text-[var(--vermilion)]">
                    [{letter}]
                  </span>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[var(--ink)]">
                      {option.labelB}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      {option.bindingDetailB}
                    </p>
                    <p className="font-serif text-[13px] italic text-[var(--ink-muted)]">
                      {partyALangLabel}: {option.bindingDetailA}
                    </p>
                  </div>
                  <span className="mt-0.5 font-mono text-[11px] uppercase tracking-wider text-[var(--ink)] underline decoration-[var(--rule-strong)] underline-offset-4 group-hover:text-[var(--vermilion)] group-hover:decoration-[var(--vermilion)]">
                    {busy ? "Verifying…" : "Lock →"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}
