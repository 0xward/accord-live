"use client";

import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import type { BilingualTerm } from "@/lib/types";

interface DisputeGuardCardProps {
  term: BilingualTerm;
  partyALangLabel: string;
  partyBLangLabel: string;
  resolvingOptionId: string | null;
  onResolve: (termId: string, optionId: string) => void;
}

export default function DisputeGuardCard({
  term,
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

  return (
    <article
      className={`rounded-2xl border p-4 transition-all duration-300 ${
        isResolved
          ? "border-emerald-500/30 bg-emerald-950/20"
          : "border-amber-400/45 bg-gradient-to-b from-amber-500/[0.11] to-amber-950/[0.14] shadow-[0_0_32px_rgba(245,158,11,0.12)]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isResolved ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <ShieldAlert className="h-4 w-4 animate-pulse text-amber-300" />
          )}
          <span
            className={`font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${
              isResolved ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            {isResolved ? "Dispute Guard Resolved" : "Dispute Guard Intercepted"}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span
            className={`rounded-full px-2.5 py-0.5 ${
              isResolved
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-amber-400/20 text-amber-200"
            }`}
          >
            {isResolved ? "ALIGNED" : `P(ambiguity) ${riskPct}%`}
          </span>
          {!isResolved && (
            <span className="text-zinc-400">conf {confPct}%</span>
          )}
        </div>
      </div>

      {/* Bilingual Trap Comparison */}
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-white/[0.06] bg-black/30 p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300/80">
            {partyALangLabel}
          </p>
          <p className="mt-1 text-sm font-semibold text-stone-100">
            {guard.headlineA}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
            {guard.whyA}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-black/30 p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-sky-300/80">
            {partyBLangLabel}
          </p>
          <p className="mt-1 text-sm font-semibold text-stone-100">
            {guard.headlineB}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
            {guard.whyB}
          </p>
        </div>
      </div>

      {/* Concrete Resolution Choices */}
      {!isResolved && guard.options.length > 0 && (
        <div className="mt-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-200/90">
            <AlertTriangle className="h-3.5 w-3.5" />
            Lock one explicit meaning in both languages to clear this risk:
          </p>
          <div className="grid gap-2">
            {guard.options.map((option) => {
              const busy = resolvingOptionId === `${term.id}:${option.id}`;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={Boolean(resolvingOptionId)}
                  onClick={() => onResolve(term.id, option.id)}
                  className="group flex w-full flex-col gap-1 rounded-xl border border-amber-300/25 bg-stone-950/75 p-3 text-left transition hover:border-amber-300/70 hover:bg-amber-400/[0.08] disabled:opacity-60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-100 group-hover:text-amber-100">
                      {option.labelB}
                    </span>
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
                    ) : (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300/90">
                        Lock term →
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-300">{option.bindingDetailB}</p>
                  <p className="border-t border-white/[0.06] pt-1 text-[11px] text-emerald-200/85">
                    {partyALangLabel}: {option.bindingDetailA}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}
