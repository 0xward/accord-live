"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";
import LanguageFlag from "./LanguageFlag";
import type { CalibratedAudit, FinancialExposure } from "@/lib/types";

interface DriftRiskDialProps {
  audit: CalibratedAudit | null;
  exposure: FinancialExposure | null;
  protectedAmount: number;
  peakRiskPct: number;
  currency: string;
  partyALang: string;
  partyBLang: string;
  signalsExpanded: boolean;
  onOpenHelp: () => void;
  onToggleSignals: () => void;
}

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

export default function DriftRiskDial({
  audit,
  exposure,
  protectedAmount,
  peakRiskPct,
  currency,
  partyALang,
  partyBLang,
  signalsExpanded,
  onOpenHelp,
  onToggleSignals,
}: DriftRiskDialProps) {
  const targetPct = audit ? Math.round(audit.overallRisk * 100) : 0;
  const [displayedPct, setDisplayedPct] = useState<number>(targetPct);
  const currentValRef = useRef<number>(targetPct);

  useEffect(() => {
    if (!audit) {
      currentValRef.current = 0;
      setDisplayedPct(0);
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const from = currentValRef.current;
    const to = targetPct;

    if (prefersReduced || from === to) {
      currentValRef.current = to;
      setDisplayedPct(to);
      return;
    }

    let rafId = 0;
    const duration = 480;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (to - from) * eased);
      currentValRef.current = next;
      setDisplayedPct(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentValRef.current = to;
        setDisplayedPct(to);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [audit, targetPct]);

  const severityTextClass = !audit
    ? "text-[var(--stage-muted)]/55"
    : targetPct >= 58
      ? "text-[#f26b52]"
      : targetPct >= 30
        ? "text-[var(--gold)]"
        : "text-[#66cf9b]";

  const severityBarColor = !audit
    ? "transparent"
    : targetPct >= 58
      ? "#f26b52"
      : targetPct >= 30
        ? "#ead29a"
        : "#66cf9b";

  const showPeakDrop = Boolean(audit && peakRiskPct > targetPct + 8);

  return (
    <div className="flex flex-col items-center justify-center bg-[#181613] px-4 py-4 text-center">
      <button
        type="button"
        onClick={onOpenHelp}
        title="How Drift Risk is calibrated"
        className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--stage-muted)] transition hover:text-[var(--gold)]"
      >
        <span>Drift Risk</span>
        <HelpCircle className="h-3 w-3 opacity-75" strokeWidth={1.75} />
      </button>

      <p
        className={`mt-1 font-mono text-3xl font-semibold tracking-tight tabular transition-colors duration-300 ${severityTextClass}`}
      >
        {audit ? `${displayedPct}%` : "——"}
      </p>

      {/* Hairline severity gauge bar */}
      <div
        className="mt-1.5 h-[3px] w-full max-w-[144px] overflow-hidden rounded-full bg-white/10"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full transition-[width,background-color] duration-500 ease-out"
          style={{
            width: audit ? `${Math.max(4, Math.min(100, targetPct))}%` : "0%",
            backgroundColor: severityBarColor,
          }}
        />
      </div>

      {exposure && exposure.atRiskAmount > 0 ? (
        <p className="mt-2 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#f26b52] tabular">
          {formatMoney(exposure.atRiskAmount, exposure.currency)} at risk
        </p>
      ) : protectedAmount > 0 ? (
        <div className="mt-2 flex flex-col items-center gap-0.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#66cf9b] tabular">
            {formatMoney(protectedAmount, exposure?.currency ?? currency)} protected ✓
          </p>
          {showPeakDrop && (
            <p className="font-mono text-[10px] text-[var(--gold)] tabular">
              ↓ from {peakRiskPct}% peak
            </p>
          )}
        </div>
      ) : audit ? (
        <div className="mt-2 flex flex-col items-center gap-0.5">
          {showPeakDrop ? (
            <p className="font-mono text-[10.5px] font-medium text-[#66cf9b] tabular">
              ↓ from {peakRiskPct}% peak
            </p>
          ) : (
            <p className="font-serif text-xs italic text-[var(--gold)]">
              {audit.readinessLabel}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.08em] text-[var(--gold)]">
          <LanguageFlag code={partyALang} className="h-[10px] w-[14px]" />
          <span>{partyALang.toUpperCase()}</span>
          <span className="text-[var(--stage-muted)]">⇄</span>
          <LanguageFlag code={partyBLang} className="h-[10px] w-[14px]" />
          <span>{partyBLang.toUpperCase()}</span>
        </div>
      )}

      {audit && (
        <button
          type="button"
          onClick={onToggleSignals}
          aria-expanded={signalsExpanded}
          className="btn-dark-tactile mt-2 inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em]"
        >
          <span>
            {signalsExpanded ? "Hide Matrix" : `${audit.signals.length} Signals`}
          </span>
          {signalsExpanded ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>
      )}
    </div>
  );
}
