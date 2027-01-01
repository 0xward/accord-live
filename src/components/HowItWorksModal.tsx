"use client";

import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, ShieldAlert, X } from "lucide-react";

interface HowItWorksModalProps {
  open: boolean;
  initialTab?: "guide" | "drift";
  onClose: () => void;
}

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Select an Export Lot or Start Blank",
    body: "Click any Indonesian craft lot (Jepara Dining Chairs, Carved Relief Panels, or Ubud Heritage Doors) to load its Pro-Forma Quote—or pick + New Blank Table to upload your own product photo and PDF/image contract.",
  },
  {
    num: "02",
    title: "Speak Live, Type, or Play a Sample",
    body: "Press Speak on Party A or Party B for live voice-replicated translation, type directly in either language, or press Play Sample Turn to watch a real cross-border clash unfold in ~3–5 seconds.",
  },
  {
    num: "03",
    title: "Intercept Spoken-vs-Document Conflicts",
    body: "When a spoken expectation clashes with the written quote (e.g., FOB Semarang sea freight vs. buyer assuming air freight & import tax included), a vermilion Dispute Guard cites the exact §Section and prices USD $ AT RISK.",
  },
  {
    num: "04",
    title: "Voice a Counter-Offer & Seal SHA-256 Ticket",
    body: "Draft a culturally fluent reply in 3 stances (Protect Margin, Split 50/50, Inclusive Upgrade), lock both languages, watch Drift Risk plunge as $ AT RISK flips to $ PROTECTED ✓, and export your SHA-256 bilateral ticket.",
  },
];

const DRIFT_SIGNALS = [
  {
    key: "semantic_drift",
    name: "Translation / Obligation Drift",
    desc: "Meaning gap between what one side committed to and what the other assumes from the translation.",
  },
  {
    key: "document_contradiction",
    name: "Spoken vs. Document Conflict",
    desc: "Spoken expectation directly contradicts a binding § clause in the attached Pro-Forma Quote or spec.",
  },
  {
    key: "delivery_incoterm_risk",
    name: "Delivery & Liability Ambiguity",
    desc: "Unclear Incoterms (FOB/CIF/DDP), ocean vs. air freight payer, customs duties, or dispatch vs. arrival timing.",
  },
  {
    key: "payment_refund_risk",
    name: "Payment, Currency & Refund Trap",
    desc: "Underspecified deposit forfeiture rules, FX exposure, payment triggers, or cancellation penalties.",
  },
  {
    key: "hidden_cost_scope_trap",
    name: "Unspoken Cost / Scope / IP Trap",
    desc: "Unsettled revision limits, import VAT/consumption tax, custom-sizing exclusions, or ownership boundaries.",
  },
];

const RUNTIME_STAGES = [
  {
    stage: "Live Voice Translation",
    model: "gemini-4-live-translate",
    role: "16 kHz PCM browser AudioWorklet streamed via short-lived ephemeral tokens for voice-replicated audio.",
  },
  {
    stage: "Bilingual Clause Compiler",
    model: "gemini-3.5-flash-lite",
    role: "Low-latency (minimal thinking) bilingual clause extraction, §Section contradiction diffing, & counter-offers.",
  },
  {
    stage: "Calibrated Drift Risk Guard",
    model: "gemini-decision-2",
    role: "Decisions API (~200 ms, 0 output tokens) evaluating 7 calibrated probability, choice, and readiness criteria.",
  },
  {
    stage: "Multimodal Quote & Cost Grounding",
    model: "gemini-helium + Search",
    role: "Indexes uploaded PDF/photo quotes into numbered clauses and prices real-world USD landed-cost exposure.",
  },
  {
    stage: "Translated Voice Playback",
    model: "gemini-3.8-flash-lite-tts",
    role: "Asynchronous translated audio synthesis for sample turns, typed turns, and diplomatic counter-offers.",
  },
];

export default function HowItWorksModal({
  open,
  initialTab = "guide",
  onClose,
}: HowItWorksModalProps) {
  const [tab, setTab] = useState<"guide" | "drift">(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#151412]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="How AccordLive Works"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-[var(--rule-strong)] bg-[var(--paper-sheet)] text-[var(--ink)] shadow-[0_28px_80px_rgba(21,20,18,0.28)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--rule)] px-6 py-5 sm:px-7">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--vermilion)]">
              Field Guide &amp; Calibration Spec
            </p>
            <h2 className="mt-1 font-serif text-2xl font-normal text-[var(--ink)]">
              How AccordLive Works
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How It Works"
            className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--rule)] px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)] transition hover:border-[var(--rule-strong)] hover:text-[var(--ink)]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex border-b border-[var(--rule)] bg-[var(--paper-tint)] px-6 sm:px-7">
          <button
            type="button"
            onClick={() => setTab("guide")}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
              tab === "guide"
                ? "border-[var(--vermilion)] text-[var(--ink)]"
                : "border-transparent text-[var(--ink-faint)] hover:text-[var(--ink-muted)]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Quick Guide (4 Steps)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("drift")}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
              tab === "drift"
                ? "border-[var(--vermilion)] text-[var(--ink)]"
                : "border-transparent text-[var(--ink-faint)] hover:text-[var(--ink-muted)]"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Drift Risk &amp; Pipeline</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-7">
          {tab === "guide" ? (
            <div className="space-y-4">
              <p className="text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                AccordLive sits between two cross-border parties speaking different
                languages. Instead of just translating words, it{" "}
                <strong className="font-medium text-[var(--ink)]">
                  compiles live bilingual clauses, audits spoken claims against your
                  written quote, prices hidden financial exposure, and seals the
                  resolved terms
                </strong>{" "}
                before either side shakes on it.
              </p>

              <div className="divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
                {WORKFLOW_STEPS.map((step) => (
                  <div key={step.num} className="flex gap-4 py-3.5">
                    <span className="shrink-0 pt-0.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--vermilion)]">
                      {step.num}
                    </span>
                    <div>
                      <h3 className="font-serif text-[16px] font-medium text-[var(--ink)]">
                        {step.title}
                      </h3>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                        {step.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-[3px] border border-[var(--rule)] bg-[var(--paper-tint)] px-4 py-3 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--forest)]">
                  Tip · Two-Device Live Table
                </span>
                <p className="mt-1">
                  Click <strong className="text-[var(--ink)]">Room</strong> in the
                  top bar to copy a Party B invite link. Open it on a second phone or
                  window—every clause, redline, and risk score syncs live with zero
                  sign-in required.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vermilion)]">
                  Calibrated Measurement — Never Arbitrary LLM Self-Grading
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  On every turn and every clause lock,{" "}
                  <code className="rounded bg-[var(--paper-tint)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--ink)]">
                    gemini-decision-2
                  </code>{" "}
                  audits the attached Pro-Forma document, full bilingual transcript,
                  and current clause lock status in a single pass (
                  <strong className="font-medium text-[var(--ink)]">
                    0 output tokens, ~200 ms
                  </strong>
                  ) across 7 independent criteria:
                </p>
              </div>

              {/* Formula Box */}
              <div className="rounded-[3px] border border-[#2c2925] bg-[#1a1816] px-4 py-3.5 text-[#f2ece1]">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#ead29a]">
                  Drift Risk Formula (Clamped 2% – 99%)
                </p>
                <p className="mt-1.5 font-mono text-[12px] leading-relaxed text-[#f7f2e7]">
                  Drift Risk = 0.55 × max(P) + 0.25 × avg(top 2 P) + 0.20 × (1 − Readiness / 4)
                </p>
                <p className="mt-1.5 text-[11.5px] text-[#b4ab9d]">
                  Combines the highest triggered signal (55%), top-two signal severity
                  (25%), and contract readiness rubric (20%). Resolving and locking a
                  clause immediately re-runs the audit to verify the drop.
                </p>
              </div>

              {/* 5 Signals */}
              <div>
                <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                  5 Calibrated Yes/No Probability Signals (Decisions API · 0–100%) + Primary Hazard + Readiness Score
                </p>
                <div className="divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
                  {DRIFT_SIGNALS.map((sig) => (
                    <div key={sig.key} className="py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[12.5px] font-semibold text-[var(--ink)]">
                          {sig.name}
                        </span>
                        <code className="font-mono text-[10.5px] text-[var(--ink-faint)]">
                          {sig.key}
                        </code>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                        {sig.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Runtime Pipeline */}
              <div>
                <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                  Runtime Pipeline (Inspect live timings in Trace)
                </p>
                <div className="divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
                  {RUNTIME_STAGES.map((item) => (
                    <div
                      key={item.stage}
                      className="grid gap-1 py-2.5 sm:grid-cols-[180px_1fr] sm:gap-3"
                    >
                      <div>
                        <p className="text-[12px] font-semibold text-[var(--ink)]">
                          {item.stage}
                        </p>
                        <code className="font-mono text-[10.5px] text-[var(--vermilion)]">
                          {item.model}
                        </code>
                      </div>
                      <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
                        {item.role}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] bg-[var(--paper-tint)] px-6 py-3.5 sm:px-7">
          <a
            href="https://github.com/0xward/accord-live"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--ink-muted)] underline underline-offset-4 transition hover:text-[var(--ink)]"
          >
            <span>Source &amp; Architecture on GitHub</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="bg-[var(--ink)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--paper-sheet)] transition hover:bg-[#2c2a26]"
          >
            Back to Table
          </button>
        </div>
      </div>
    </div>
  );
}
