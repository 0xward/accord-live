"use client";

import { useState } from "react";
import LanguageFlag from "./LanguageFlag";
import type {
  BilingualTerm,
  CounterOfferDraft,
  CounterOfferStance,
  FinancialExposure,
} from "@/lib/types";

interface DisputeGuardCardProps {
  term: BilingualTerm;
  clauseIndex: number;
  partyALangCode: string;
  partyBLangCode: string;
  partyALangLabel: string;
  partyBLangLabel: string;
  highlighted?: boolean;
  exposure: FinancialExposure | null;
  resolvingOptionId: string | null;
  counterDraft: CounterOfferDraft | null;
  draftingStance: CounterOfferStance | null;
  onResolve: (termId: string, optionId: string) => void;
  onDraftCounterOffer: (term: BilingualTerm, stance: CounterOfferStance) => void;
  onPlayCounterAudio: (draft: CounterOfferDraft) => void;
  onCommitCounterOffer: (term: BilingualTerm, draft: CounterOfferDraft) => void;
}

const STANCE_OPTIONS: Array<{
  stance: CounterOfferStance;
  label: string;
  hint: string;
}> = [
  {
    stance: "protect-margin",
    label: "Protect Margin",
    hint: "Hold original price, exclude hidden extras",
  },
  {
    stance: "split-cost",
    label: "Split Cost 50/50",
    hint: "Share disputed fees symmetrically",
  },
  {
    stance: "inclusive-upgrade",
    label: "Inclusive Upgrade",
    hint: "Include extras at an explicit adjusted rate",
  },
];

function formatMoney(amount: number, currency = "USD"): string {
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

export default function DisputeGuardCard({
  term,
  clauseIndex,
  partyALangCode,
  partyBLangCode,
  partyALangLabel,
  partyBLangLabel,
  highlighted = false,
  exposure,
  resolvingOptionId,
  counterDraft,
  draftingStance,
  onResolve,
  onDraftCounterOffer,
  onPlayCounterAudio,
  onCommitCounterOffer,
}: DisputeGuardCardProps) {
  const [breakdownOpen, setBreakdownOpen] = useState(true);

  const guard = term.guard;
  if (!guard) return null;

  const isResolved = Boolean(guard.resolvedOptionId);
  const riskPct = Math.round(guard.riskProbability * 100);
  const confPct = Math.round(guard.confidence * 100);
  const clauseNum = String(clauseIndex + 1).padStart(2, "0");
  const contradiction = guard.documentContradiction;
  const hasExposure = Boolean(exposure && exposure.atRiskAmount > 0 && !isResolved);
  const committingCounter = resolvingOptionId === `${term.id}:counter:${counterDraft?.stance ?? ""}`;

  return (
    <article
      id={`clause-${term.id}`}
      className={`clause-enter scroll-mt-6 border-b border-[var(--rule)] py-6 transition-colors ${
        isResolved
          ? "bg-[var(--paper-verified)]/60 px-4"
          : "border-l-2 border-l-[var(--vermilion)] bg-[var(--paper-redline)] pl-5 pr-4"
      } ${highlighted ? "clause-flash" : ""}`}
    >
      {/* Redline stamp header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="font-mono text-xs text-[var(--ink-faint)] tabular">
            §{clauseNum}
          </span>
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--vermilion)]">
            {isResolved
              ? "Ambiguity Resolved"
              : contradiction
                ? "Redline Intercept · Spoken vs. Document Contradiction"
                : "Redline Intercept · Ambiguity Caught"}
          </span>
        </div>

        <div className="flex items-baseline gap-3 font-mono text-[11px] tabular">
          <span className="font-semibold text-[var(--vermilion)]">
            P(drift) = {riskPct}%
          </span>
          <span className="text-[var(--ink-faint)]">conf {confPct}%</span>
        </div>
      </div>

      {/* Upgrade 1: Spoken vs. Written Document Contradiction Diff */}
      {contradiction && (
        <div className="mt-4 border border-[rgba(191,52,29,0.28)] bg-[var(--paper-sheet)]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] bg-[var(--paper-tint)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em]">
            <span className="font-semibold text-[var(--vermilion)]">
              Document Conflict · {contradiction.documentName} ({contradiction.section})
            </span>
            <span className="text-[var(--ink-muted)]">Source-Cited Proof</span>
          </div>
          <div className="grid divide-y divide-[var(--rule)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                Written Document ({contradiction.section})
              </p>
              <p className="mt-1 font-serif text-[13.5px] leading-relaxed text-[var(--ink)]">
                “{contradiction.documentExcerpt}”
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--vermilion)]">
                Spoken Claim
              </p>
              <p className="mt-1 font-serif text-[13.5px] italic leading-relaxed text-[var(--ink)]">
                “{contradiction.spokenClaim}”
              </p>
            </div>
          </div>
          <div className="border-t border-[var(--rule)] px-4 py-2 text-xs text-[var(--ink-muted)]">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--vermilion)]">
              Variance:{" "}
            </span>
            {contradiction.conflictSummary}
          </div>
        </div>
      )}

      {/* Upgrade 2: Live Financial Exposure Strip (Google Search Grounded) */}
      {hasExposure && exposure && (
        <div className="mt-3 border border-[var(--rule-strong)] bg-[var(--paper-sheet)] px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                Financial Exposure
              </span>
              <span className="font-mono text-base font-semibold text-[var(--vermilion)] tabular">
                {formatMoney(exposure.atRiskAmount, exposure.currency)} at risk
              </span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular">
                ({exposure.percentOfDeal}% of{" "}
                {formatMoney(exposure.dealTotal, exposure.currency)} deal)
              </span>
            </div>

            <button
              type="button"
              onClick={() => setBreakdownOpen((v) => !v)}
              aria-expanded={breakdownOpen}
              className="btn-tactile px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em]"
            >
              {breakdownOpen
                ? "Hide Breakdown ▴"
                : `Itemized Cost (${exposure.breakdown.length}) ▾`}
            </button>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
            {exposure.marginWarning}
            {exposure.groundedWithSearch && (
              <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--forest)]">
                · Live Rate Grounded
              </span>
            )}
          </p>

          {exposure.breakdown.length > 0 && (
            <div
              className="accord-reveal"
              data-open={breakdownOpen ? "true" : "false"}
            >
              <div>
                <div className="mt-3 border-t border-[var(--rule)] pt-2.5">
                  <div className="divide-y divide-[var(--rule)]">
                    {exposure.breakdown.map((item, idx) => (
                      <div
                        key={`${item.label}-${idx}`}
                        className="flex items-baseline justify-between gap-4 py-1.5 text-xs"
                      >
                        <div>
                          <span className="font-medium text-[var(--ink)]">{item.label}</span>
                          <span className="ml-2 text-[var(--ink-muted)]">{item.rationale}</span>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-medium text-[var(--vermilion)] tabular">
                          {formatMoney(item.estimatedAmount, exposure.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {exposure.sources.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--rule)] pt-2 font-mono text-[10px] text-[var(--ink-faint)]">
                      <span className="uppercase tracking-[0.12em]">Sources:</span>
                      {exposure.sources.map((src, idx) => (
                        <a
                          key={`${src.url}-${idx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline decoration-[var(--rule-strong)] underline-offset-2 hover:text-[var(--ink)]"
                        >
                          {src.title} ↗
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bilingual Drift Explanation */}
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
            <LanguageFlag code={partyALangCode} className="h-[10px] w-[14px]" />
            <span>
              {partyALangLabel} · {term.category}
            </span>
          </p>
          <h3 className="mt-1 font-serif text-lg font-medium leading-snug text-[var(--ink)]">
            {guard.headlineA}
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-muted)]">
            {guard.whyA}
          </p>
        </div>

        <div className="border-t border-[var(--rule)] pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
            <LanguageFlag code={partyBLangCode} className="h-[10px] w-[14px]" />
            <span>
              {partyBLangLabel} · {term.category}
            </span>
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
          <div className="mt-3 divide-y divide-[var(--rule)] rounded-[4px] border border-[var(--rule-strong)] bg-[var(--paper-sheet)]">
            {guard.options.map((option, idx) => {
              const letter = idx === 0 ? "A" : "B";
              const busy = resolvingOptionId === `${term.id}:${option.id}`;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={Boolean(resolvingOptionId)}
                  onClick={() => onResolve(term.id, option.id)}
                  className="group grid w-full cursor-pointer grid-cols-[28px_1fr_auto] items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--paper-tint)] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <span className="font-mono text-xs font-semibold text-[var(--ink-faint)] group-hover:text-[var(--vermilion)]">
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
                  <span className="btn-tactile shrink-0 whitespace-nowrap px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-wider group-hover:border-[var(--ink)] group-hover:bg-[var(--ink)] group-hover:text-[var(--paper-sheet)]">
                    {busy ? "Verifying…" : "Lock Clause →"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Upgrade 3: Diplomatic Counter-Offer Voice Co-Pilot */}
      {!isResolved && (
        <div className="mt-4 border-t border-[rgba(191,52,29,0.2)] pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
              Diplomatic Counter-Offer Voice Co-Pilot
            </p>
            <span className="font-mono text-[10px] text-[var(--ink-faint)]">
              Click a stance to draft &amp; voice a face-saving reply in {partyBLangLabel}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            {STANCE_OPTIONS.map((item) => {
              const isSelected = counterDraft?.stance === item.stance;
              const isDrafting = draftingStance === item.stance;
              return (
                <button
                  key={item.stance}
                  type="button"
                  disabled={Boolean(draftingStance) || Boolean(resolvingOptionId)}
                  onClick={() => onDraftCounterOffer(term, item.stance)}
                  title={item.hint}
                  className={`px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] ${
                    isSelected ? "btn-primary-tactile" : "btn-tactile"
                  }`}
                >
                  {isDrafting ? "Drafting…" : item.label}
                </button>
              );
            })}
          </div>

          {counterDraft && (
            <div className="mt-3 rounded-[4px] border border-[var(--rule-strong)] bg-[var(--paper-sheet)] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] pb-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--forest)]">
                  {counterDraft.stanceLabel} · Ready to Speak ({partyBLangLabel})
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {counterDraft.projectedSavingsNote}
                </span>
              </div>

              <p className="mt-3 font-serif text-[15px] leading-relaxed text-[var(--ink)]">
                “{counterDraft.spokenForCounterparty}”
              </p>
              <p className="mt-1.5 border-l border-[var(--rule-strong)] pl-3 text-xs italic text-[var(--ink-muted)]">
                {partyALangLabel}: {counterDraft.meaningForOrigin}
              </p>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] pt-3">
                <div className="flex items-center gap-3">
                  {counterDraft.audioBase64 && (
                    <button
                      type="button"
                      onClick={() => onPlayCounterAudio(counterDraft)}
                      className="btn-tactile px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em]"
                    >
                      Replay Voice ▸
                    </button>
                  )}
                  <span className="font-mono text-[10px] text-[var(--ink-faint)]">
                    Locks revised bilingual clause upon confirmation
                  </span>
                </div>

                <button
                  type="button"
                  disabled={Boolean(resolvingOptionId)}
                  onClick={() => onCommitCounterOffer(term, counterDraft)}
                  className="cursor-pointer rounded-[4px] border border-[#12422d] bg-[var(--forest)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--paper-sheet)] shadow-[0_2px_0_#0d3322] transition hover:bg-[#144731] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {committingCounter
                    ? "Locking Counter-Offer…"
                    : "Speak & Lock Counter-Offer →"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
