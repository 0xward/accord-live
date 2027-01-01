"use client";

import { useMemo } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, Play } from "lucide-react";
import LanguageFlag, { getPartyInitials } from "./LanguageFlag";
import {
  SUPPORTED_LANGUAGES,
  type BilingualTerm,
  type PartySide,
  type Utterance,
} from "@/lib/types";

interface SpokenRecordPanelProps {
  utterances: Utterance[];
  terms: BilingualTerm[];
  partyAName: string;
  partyBName: string;
  partyALang: string;
  partyBLang: string;
  liveSide: PartySide | null;
  liveStatus: "idle" | "connecting" | "listening" | "translating";
  liveInputTranscript: string;
  liveOutputTranscript: string;
  processingSide: PartySide | null;
  processingElapsed: number;
  playingUtteranceId: string | null;
  onReplayUtterance: (utterance: Utterance) => void;
  onInspectClause: (termId: string) => void;
}

function langLabel(code: string): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();
}

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

function VoiceEqualizer({ colorClass = "bg-current" }: { colorClass?: string }) {
  return (
    <span className="inline-flex h-3 items-end gap-[2px]" aria-hidden="true">
      <span className={`voice-bar-1 h-full w-[2.5px] rounded-full ${colorClass}`} />
      <span className={`voice-bar-2 h-full w-[2.5px] rounded-full ${colorClass}`} />
      <span className={`voice-bar-3 h-full w-[2.5px] rounded-full ${colorClass}`} />
    </span>
  );
}

export default function SpokenRecordPanel({
  utterances,
  terms,
  partyAName,
  partyBName,
  partyALang,
  partyBLang,
  liveSide,
  liveStatus,
  liveInputTranscript,
  liveOutputTranscript,
  processingSide,
  processingElapsed,
  playingUtteranceId,
  onReplayUtterance,
  onInspectClause,
}: SpokenRecordPanelProps) {
  // Mirror the exact clause numbering used in the left Living Bilateral Accord sheet:
  // Active unresolved redlines come first (§01..§k), followed by remaining clauses (§k+1..§n).
  const orderedClauses = useMemo(() => {
    const activeRedlines = terms.filter(
      (t) => t.status === "disputed" && t.guard && !t.guard.resolvedOptionId,
    );
    const activeIds = new Set(activeRedlines.map((t) => t.id));
    const others = terms.filter((t) => !activeIds.has(t.id));
    return [...activeRedlines, ...others].map((term, index) => ({
      term,
      clauseNum: String(index + 1).padStart(2, "0"),
      isActiveRedline: activeIds.has(term.id),
    }));
  }, [terms]);

  const activeLiveSide = liveSide ?? processingSide;
  const activeSpeakerName =
    activeLiveSide === "A" ? partyAName : activeLiveSide === "B" ? partyBName : "";
  const activeSourceLang =
    activeLiveSide === "A" ? partyALang : activeLiveSide === "B" ? partyBLang : "";
  const activeTargetLang =
    activeLiveSide === "A" ? partyBLang : activeLiveSide === "B" ? partyALang : "";

  const initialsA = getPartyInitials(partyAName, "PA");
  const initialsB = getPartyInitials(partyBName, "PB");

  return (
    <aside className="flex min-w-0 flex-col bg-[#efeae0]/80 px-5 py-6 sm:px-7">
      {/* Panel Header with Live Status + Side A / Side B Legend */}
      <div className="border-b border-[var(--rule-strong)] pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink)]">
              Spoken Record
            </h2>
            {activeLiveSide && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(191,52,29,0.3)] bg-[var(--paper-redline)] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--vermilion)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--vermilion)]" />
                Live
              </span>
            )}
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] tabular">
            {utterances.length} {utterances.length === 1 ? "turn" : "turns"}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-[var(--ink-muted)]">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#9e772b]" />
            <span className="truncate font-medium text-[var(--ink)]">{partyAName || "Party A"}</span>
            <span className="text-[var(--ink-faint)]">Side A</span>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#3f5573]" />
            <span className="truncate font-medium text-[var(--ink)]">{partyBName || "Party B"}</span>
            <span className="text-[var(--ink-faint)]">Side B</span>
          </span>
        </div>
      </div>

      {/* Turn Cards + Live Card */}
      <div className="mt-4 flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        {utterances.length === 0 && !activeLiveSide ? (
          <div className="rounded-[5px] border border-[var(--rule)] bg-[var(--paper-sheet)] p-4 shadow-[0_1px_2px_rgba(21,20,18,0.05)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#c7a762]/55 bg-[#2f281d] font-mono text-[10px] font-semibold text-[var(--gold)]">
                  {initialsA}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-[var(--ink)]">
                    {partyAName || "Party A"}
                  </p>
                  <p className="flex items-center gap-1 font-mono text-[9.5px] uppercase text-[var(--ink-faint)]">
                    <LanguageFlag code={partyALang} className="h-[9px] w-[13px]" />
                    <span>{partyALang.toUpperCase()}</span>
                  </p>
                </div>
              </div>

              <span className="font-mono text-xs text-[var(--ink-faint)]">⇄</span>

              <div className="flex min-w-0 items-center gap-2 text-right">
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-[var(--ink)]">
                    {partyBName || "Party B"}
                  </p>
                  <p className="flex items-center justify-end gap-1 font-mono text-[9.5px] uppercase text-[var(--ink-faint)]">
                    <span>{partyBLang.toUpperCase()}</span>
                    <LanguageFlag code={partyBLang} className="h-[9px] w-[13px]" />
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#6c82a3]/50 bg-[#1f242c] font-mono text-[10px] font-semibold text-[#d7e2f2]">
                  {initialsB}
                </span>
              </div>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-muted)]">
              Each spoken or typed turn appears here with bilingual translation,
              voice replay, and direct jump links to any redline or locked clause it
              triggered.
            </p>
          </div>
        ) : (
          <>
            {utterances.map((u, idx) => {
              const isCounter = u.mode === "counter-offer";
              const isSideA = u.side === "A";
              const speaker = isSideA ? partyAName : partyBName;
              const initials = isSideA ? initialsA : initialsB;
              const isPlaying = playingUtteranceId === u.id;

              // Find clauses linked to this utterance
              let linkedMatches = orderedClauses.filter(
                (entry) => entry.term.sourceUtteranceId === u.id,
              );
              if (linkedMatches.length === 0 && isCounter) {
                linkedMatches = orderedClauses.filter(
                  (entry) =>
                    entry.term.status === "locked" &&
                    Boolean(entry.term.guard?.resolvedOptionId?.startsWith("counter:")),
                );
              }

              // Prioritize active redline first, then locked, then proposed
              const primaryLink =
                linkedMatches.find((m) => m.isActiveRedline) ??
                linkedMatches.find((m) => m.term.status === "locked") ??
                linkedMatches[0] ??
                null;

              const borderClass = isCounter
                ? "border-l-[var(--forest)]"
                : isSideA
                  ? "border-l-[#9e772b]"
                  : "border-l-[#3f5573]";

              const avatarClass = isCounter
                ? "border-[#19593e] bg-[#19593e] text-[#f1f7f3]"
                : isSideA
                  ? "border-[#c7a762]/55 bg-[#2f281d] text-[var(--gold)]"
                  : "border-[#6c82a3]/50 bg-[#1f242c] text-[#d7e2f2]";

              const sideBadgeClass = isCounter
                ? "border-[rgba(25,89,62,0.28)] bg-[var(--paper-verified)] text-[var(--forest)]"
                : isSideA
                  ? "border-[#c7a762]/45 bg-[#f7f1e1] text-[#735418]"
                  : "border-[#3f5573]/30 bg-[#eef2f7] text-[#2e415c]";

              const showFooter = Boolean(u.audioBase64 || primaryLink);

              return (
                <article
                  key={u.id}
                  className={`turn-enter rounded-[5px] border border-[var(--rule)] border-l-[3px] bg-[var(--paper-sheet)] p-3.5 shadow-[0_1px_2px_rgba(21,20,18,0.06)] ${borderClass}`}
                >
                  {/* Turn Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold tracking-[0.04em] ${avatarClass}`}
                      >
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-[#151412]">
                            {speaker}
                          </span>
                          <span
                            className={`rounded-[3px] border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] ${sideBadgeClass}`}
                          >
                            {isCounter ? "Counter-Offer" : isSideA ? "Side A" : "Side B"}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--ink-faint)]">
                          <span className="tabular">#{String(idx + 1).padStart(2, "0")}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                            <LanguageFlag code={u.sourceLang} className="h-[9px] w-[13px]" />
                            <span>{u.sourceLang.toUpperCase()}</span>
                            <span className="text-[var(--ink-faint)]">→</span>
                            <LanguageFlag code={u.targetLang} className="h-[9px] w-[13px]" />
                            <span>{u.targetLang.toUpperCase()}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-[10px] text-[var(--ink-faint)] tabular">
                      {formatClock(u.timestamp)}
                    </span>
                  </div>

                  {/* Original Utterance */}
                  <p className="mt-2.5 text-[14px] font-medium leading-[1.55] text-[#151412]">
                    “{u.originalText}”
                  </p>

                  {/* Translated Inner Quote Block */}
                  <div className="mt-2.5 rounded-[4px] border border-[var(--rule)] bg-[#f4f0e6] px-3 py-2.5">
                    <div className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      <LanguageFlag code={u.targetLang} className="h-[9px] w-[13px]" />
                      <span>{langLabel(u.targetLang)} Translation</span>
                    </div>
                    <p className="mt-1 font-serif text-[14px] leading-[1.55] text-[#2a2824]">
                      {u.translatedText}
                    </p>
                  </div>

                  {/* Action Footer: Voice Replay & Cross-Highlight Clause Jump */}
                  {showFooter && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-2.5">
                      <div>
                        {u.audioBase64 && (
                          <button
                            type="button"
                            onClick={() => onReplayUtterance(u)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] transition ${
                              isPlaying
                                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper-sheet)]"
                                : "btn-tactile"
                            }`}
                          >
                            {isPlaying ? (
                              <>
                                <VoiceEqualizer colorClass="bg-[var(--gold)]" />
                                <span>Playing…</span>
                              </>
                            ) : (
                              <>
                                <Play className="h-2.5 w-2.5 fill-current" />
                                <span>Replay Voice</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {primaryLink && (
                        <button
                          type="button"
                          onClick={() => onInspectClause(primaryLink.term.id)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-[4px] border px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.05em] transition ${
                            primaryLink.isActiveRedline
                              ? "border-[rgba(191,52,29,0.35)] bg-[var(--paper-redline)] text-[var(--vermilion)] hover:border-[var(--vermilion)] hover:bg-[#fae8e2]"
                              : primaryLink.term.status === "locked"
                                ? "border-[rgba(25,89,62,0.3)] bg-[var(--paper-verified)] text-[var(--forest)] hover:border-[var(--forest)]"
                                : "border-[var(--rule-strong)] bg-[var(--paper)] text-[var(--ink)] hover:border-[var(--ink)]"
                          }`}
                        >
                          {primaryLink.isActiveRedline ? (
                            <>
                              <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={2} />
                              <span>Triggered §{primaryLink.clauseNum} Redline · Inspect</span>
                              <ArrowRight className="h-3 w-3 shrink-0" strokeWidth={2} />
                            </>
                          ) : primaryLink.term.status === "locked" ? (
                            <>
                              <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2} />
                              <span>Linked to §{primaryLink.clauseNum} Locked</span>
                            </>
                          ) : (
                            <>
                              <span>Linked to §{primaryLink.clauseNum} · Inspect</span>
                              <ArrowRight className="h-3 w-3 shrink-0" strokeWidth={2} />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {/* Live Listening / Interpreting Card (Granola-inspired active waveform card) */}
            {activeLiveSide && (
              <div
                className={`turn-enter rounded-[5px] border border-[var(--rule-strong)] border-l-[3px] bg-[var(--paper-sheet)] p-3.5 shadow-[0_2px_8px_rgba(21,20,18,0.08)] ${
                  activeLiveSide === "A" ? "border-l-[#9e772b]" : "border-l-[#3f5573]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <VoiceEqualizer colorClass="bg-[var(--vermilion)]" />
                    <span className="truncate font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ink)]">
                      {liveSide
                        ? liveStatus === "connecting"
                          ? `Connecting ${activeSpeakerName}…`
                          : liveStatus === "translating"
                            ? `Translating ${activeSpeakerName}…`
                            : `Listening to ${activeSpeakerName}…`
                        : `Interpreting ${activeSpeakerName}…`}
                    </span>
                  </div>
                  {processingSide ? (
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-[var(--vermilion)] tabular">
                      {processingElapsed.toFixed(1)}s
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[9.5px] uppercase text-[var(--ink-muted)]">
                      <LanguageFlag code={activeSourceLang} className="h-[9px] w-[13px]" />
                      <span>→</span>
                      <LanguageFlag code={activeTargetLang} className="h-[9px] w-[13px]" />
                    </span>
                  )}
                </div>

                {liveSide && (liveInputTranscript || liveOutputTranscript) ? (
                  <div className="mt-2.5 space-y-1.5">
                    {liveInputTranscript && (
                      <p className="text-[13.5px] font-medium leading-relaxed text-[#151412]">
                        “{liveInputTranscript}”
                      </p>
                    )}
                    {liveOutputTranscript && (
                      <p className="rounded-[4px] border border-[var(--rule)] bg-[#f4f0e6] px-2.5 py-2 font-serif text-[13.5px] leading-relaxed text-[#2a2824]">
                        {liveOutputTranscript}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                    {liveSide
                      ? "Streaming live voice translation and tracking commercial commitments…"
                      : "Extracting bilateral clauses, cross-checking attached document, and calibrating drift risk…"}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
