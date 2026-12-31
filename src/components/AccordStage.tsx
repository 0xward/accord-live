"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  Activity,
  Archive,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  KeyRound,
  LogOut,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import AcousticRibbon from "./AcousticRibbon";
import AccordMemoModal from "./AccordMemoModal";
import DisputeGuardCard from "./DisputeGuardCard";
import InviteRoomModal from "./InviteRoomModal";
import {
  saveVerifiedAccord,
  signInWithGooglePopup,
  signOutUser,
  subscribeArchivedAccords,
  subscribeAuth,
} from "@/lib/firebase";
import {
  LiveTranslateSession,
  playBase64Audio,
} from "@/lib/live-translate-client";
import { getScenarioById, NEGOTIATION_SCENARIOS } from "@/lib/scenarios";
import {
  SUPPORTED_LANGUAGES,
  type ArchivedAccord,
  type BilingualTerm,
  type CalibratedAudit,
  type PartySide,
  type RoomSnapshot,
  type TelemetryEntry,
  type Utterance,
} from "@/lib/types";

function langLabel(code: string): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code;
}

function makeRoomId(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

export default function AccordStage() {
  const initialScenario = NEGOTIATION_SCENARIOS[0];

  // Room & scenario state
  const [roomId, setRoomId] = useState<string>("");
  const [activeDeviceSide, setActiveDeviceSide] = useState<PartySide | "BOTH">("BOTH");
  const [scenarioId, setScenarioId] = useState<string>(initialScenario.id);
  const [title, setTitle] = useState<string>(initialScenario.title);
  const [partyAName, setPartyAName] = useState<string>(initialScenario.partyAName);
  const [partyBName, setPartyBName] = useState<string>(initialScenario.partyBName);
  const [partyALang, setPartyALang] = useState<string>(initialScenario.partyALang);
  const [partyBLang, setPartyBLang] = useState<string>(initialScenario.partyBLang);
  const [rehearsalStep, setRehearsalStep] = useState<number>(0);

  // Conversation & Accord state
  const [utterances, setUtterances] = useState<Utterance[]>([]);
  const [terms, setTerms] = useState<BilingualTerm[]>([]);
  const [audit, setAudit] = useState<CalibratedAudit | null>(null);
  const [peakRisk, setPeakRisk] = useState<number>(0);
  const [telemetry, setTelemetry] = useState<TelemetryEntry[]>([]);

  // Interactive audio & inputs
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState<boolean>(true);
  const [liveSide, setLiveSide] = useState<PartySide | null>(null);
  const [liveStatus, setLiveStatus] = useState<
    "idle" | "connecting" | "listening" | "translating"
  >("idle");
  const [liveInputTranscript, setLiveInputTranscript] = useState<string>("");
  const [liveOutputTranscript, setLiveOutputTranscript] = useState<string>("");
  const [levelA, setLevelA] = useState<number>(0);
  const [levelB, setLevelB] = useState<number>(0);
  const [draftA, setDraftA] = useState<string>("");
  const [draftB, setDraftB] = useState<string>("");
  const [processingSide, setProcessingSide] = useState<PartySide | null>(null);
  const [resolvingKey, setResolvingKey] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Modals & Drawers
  const [memoOpen, setMemoOpen] = useState<boolean>(false);
  const [inviteOpen, setInviteOpen] = useState<boolean>(false);
  const [traceOpen, setTraceOpen] = useState<boolean>(false);
  const [archiveOpen, setArchiveOpen] = useState<boolean>(false);
  const [keyModalOpen, setKeyModalOpen] = useState<boolean>(false);
  const [signalsExpanded, setSignalsExpanded] = useState<boolean>(false);

  // API key & server status
  const [serverKeyConfigured, setServerKeyConfigured] = useState<boolean | null>(null);
  const [customApiKey, setCustomApiKey] = useState<string>("");
  const [keyDraft, setKeyDraft] = useState<string>("");
  const [roomSyncConnected, setRoomSyncConnected] = useState<boolean>(false);

  // Firebase Auth & Firestore Archive
  const [user, setUser] = useState<User | null>(null);
  const [archivedAccords, setArchivedAccords] = useState<ArchivedAccord[]>([]);
  const [savingToArchive, setSavingToArchive] = useState<boolean>(false);
  const [savedAccordId, setSavedAccordId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string | null>(null);

  const liveSessionRef = useRef<LiveTranslateSession | null>(null);
  const suppressSyncRef = useRef<boolean>(false);

  const activeScenario = useMemo(
    () => (scenarioId === "custom" ? null : getScenarioById(scenarioId)),
    [scenarioId],
  );

  // Initialize room from URL query or generate fresh room ID
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryRoom = params.get("room");
    const querySide = params.get("side");
    if (queryRoom && /^[a-zA-Z0-9_-]{4,24}$/.test(queryRoom)) {
      setRoomId(queryRoom);
    } else {
      setRoomId(makeRoomId());
    }
    if (querySide === "A" || querySide === "B") {
      setActiveDeviceSide(querySide);
    }

    const storedKey = sessionStorage.getItem("accordlive_gemini_key") || "";
    if (storedKey) {
      setCustomApiKey(storedKey);
      setKeyDraft(storedKey);
    }

    fetch("/api/health")
      .then((res) => res.json())
      .then((data: { serverKeyConfigured?: boolean }) => {
        setServerKeyConfigured(Boolean(data.serverKeyConfigured));
      })
      .catch(() => {
        setServerKeyConfigured(false);
      });
  }, []);

  // Subscribe to Firebase Auth & owner-scoped Firestore archive
  useEffect(() => {
    let unsubArchive: (() => void) | null = null;
    const unsubAuth = subscribeAuth((nextUser) => {
      setUser(nextUser);
      unsubArchive?.();
      unsubArchive = null;
      if (!nextUser) {
        setArchivedAccords([]);
        return;
      }
      unsubArchive = subscribeArchivedAccords(
        nextUser.uid,
        (items) => {
          setArchivedAccords(items);
          setArchiveError(null);
        },
        (err) => {
          setArchiveError(err.message);
        },
      );
    });

    return () => {
      unsubArchive?.();
      unsubAuth();
    };
  }, []);

  // Subscribe to two-device live room SSE updates
  useEffect(() => {
    if (!roomId) return;
    const es = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}`);

    es.onopen = () => setRoomSyncConnected(true);
    es.onerror = () => setRoomSyncConnected(false);
    es.onmessage = (event) => {
      try {
        const snapshot = JSON.parse(event.data) as RoomSnapshot;
        if (
          snapshot.utterances.length === 0 &&
          snapshot.terms.length === 0 &&
          activeDeviceSide === "BOTH"
        ) {
          return;
        }
        suppressSyncRef.current = true;
        setTitle(snapshot.title);
        setPartyALang(snapshot.partyALang);
        setPartyBLang(snapshot.partyBLang);
        setPartyAName(snapshot.partyAName);
        setPartyBName(snapshot.partyBName);
        setScenarioId(snapshot.scenarioId);
        setUtterances(snapshot.utterances);
        setTerms(snapshot.terms);
        setAudit(snapshot.audit);
        setPeakRisk(snapshot.peakRisk);
        setTimeout(() => {
          suppressSyncRef.current = false;
        }, 120);
      } catch {
        // Ignore malformed SSE packets.
      }
    };

    return () => {
      es.close();
      setRoomSyncConnected(false);
    };
  }, [roomId, activeDeviceSide]);

  const broadcastRoomState = useCallback(
    async (override?: Partial<RoomSnapshot>) => {
      if (!roomId || suppressSyncRef.current) return;
      const snapshot: RoomSnapshot = {
        roomId,
        title: override?.title ?? title,
        partyALang: override?.partyALang ?? partyALang,
        partyBLang: override?.partyBLang ?? partyBLang,
        partyAName: override?.partyAName ?? partyAName,
        partyBName: override?.partyBName ?? partyBName,
        scenarioId: override?.scenarioId ?? scenarioId,
        utterances: override?.utterances ?? utterances,
        terms: override?.terms ?? terms,
        audit: override?.audit !== undefined ? override.audit : audit,
        peakRisk: override?.peakRisk ?? peakRisk,
        locked: override?.locked ?? false,
        updatedAt: new Date().toISOString(),
      };
      try {
        await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(snapshot),
        });
      } catch {
        // Non-blocking sync.
      }
    },
    [
      roomId,
      title,
      partyALang,
      partyBLang,
      partyAName,
      partyBName,
      scenarioId,
      utterances,
      terms,
      audit,
      peakRisk,
    ],
  );

  const ensureApiKeyAvailable = useCallback((): boolean => {
    if (serverKeyConfigured || customApiKey.trim().length >= 16) return true;
    setKeyModalOpen(true);
    setErrorBanner("Connect a Gemini API key to run live translation and Dispute Guard.");
    return false;
  }, [serverKeyConfigured, customApiKey]);

  const submitTurn = useCallback(
    async (params: {
      side: PartySide;
      text: string;
      existingTranslatedText?: string;
      mode: "live-voice" | "rehearsal" | "typed";
    }) => {
      if (!params.text.trim()) return;
      if (!ensureApiKeyAvailable()) return;

      setErrorBanner(null);
      setProcessingSide(params.side);
      setSavedAccordId(null);

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (customApiKey.trim()) {
          headers["x-gemini-api-key"] = customApiKey.trim();
        }

        const response = await fetch("/api/accord/process-turn", {
          method: "POST",
          headers,
          body: JSON.stringify({
            side: params.side,
            partyALang,
            partyBLang,
            partyAName,
            partyBName,
            utteranceText: params.text.trim(),
            existingTranslatedText: params.existingTranslatedText,
            mode: params.mode,
            synthesizeAudio: voiceOutputEnabled && params.mode !== "live-voice",
            priorUtterances: utterances.map((u) => ({
              ...u,
              audioBase64: undefined,
            })),
            existingTerms: terms,
          }),
        });

        const payload = (await response.json()) as {
          utterance?: Utterance;
          terms?: BilingualTerm[];
          audit?: CalibratedAudit;
          telemetry?: TelemetryEntry[];
          error?: string;
        };

        if (!response.ok || !payload.utterance || !payload.terms || !payload.audit) {
          throw new Error(payload.error || "Gemini runtime request failed.");
        }

        const nextUtterances = [...utterances, payload.utterance];
        const nextPeak = Math.max(peakRisk, payload.audit.overallRisk);

        setUtterances(nextUtterances);
        setTerms(payload.terms);
        setAudit(payload.audit);
        setPeakRisk(nextPeak);
        if (payload.telemetry?.length) {
          setTelemetry((prev) => [...payload.telemetry!, ...prev].slice(0, 24));
        }

        void broadcastRoomState({
          utterances: nextUtterances,
          terms: payload.terms,
          audit: payload.audit,
          peakRisk: nextPeak,
        });

        if (voiceOutputEnabled && payload.utterance.audioBase64) {
          const targetSetter = params.side === "A" ? setLevelB : setLevelA;
          void playBase64Audio(
            payload.utterance.audioBase64,
            payload.utterance.audioMimeType || "audio/wav",
            targetSetter,
          );
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : "Failed to process turn.");
      } finally {
        setProcessingSide(null);
      }
    },
    [
      ensureApiKeyAvailable,
      customApiKey,
      partyALang,
      partyBLang,
      partyAName,
      partyBName,
      voiceOutputEnabled,
      utterances,
      terms,
      peakRisk,
      broadcastRoomState,
    ],
  );

  const toggleLiveMic = async (side: PartySide) => {
    if (liveSide === side && liveSessionRef.current) {
      liveSessionRef.current.stopAndFinish();
      return;
    }

    if (liveSessionRef.current) {
      liveSessionRef.current.cancel();
      liveSessionRef.current = null;
    }

    if (!ensureApiKeyAvailable()) return;

    setErrorBanner(null);
    setLiveSide(side);
    setLiveInputTranscript("");
    setLiveOutputTranscript("");

    const sourceLang = side === "A" ? partyALang : partyBLang;
    const targetLang = side === "A" ? partyBLang : partyALang;

    const session = new LiveTranslateSession({
      onStatus: (status) => {
        if (status === "closed") {
          setLiveStatus("idle");
          setLiveSide(null);
          setLevelA(0);
          setLevelB(0);
        } else {
          setLiveStatus(status);
        }
      },
      onInputLevel: (lvl) => (side === "A" ? setLevelA(lvl) : setLevelB(lvl)),
      onOutputLevel: (lvl) => (side === "A" ? setLevelB(lvl) : setLevelA(lvl)),
      onInputTranscript: (text) => setLiveInputTranscript(text),
      onOutputTranscript: (text) => setLiveOutputTranscript(text),
      onComplete: (result) => {
        liveSessionRef.current = null;
        setTelemetry((prev) => [
          {
            id: `tel-live-${Date.now()}`,
            timestamp: new Date().toISOString(),
            stage: "live-translate",
            model: result.model,
            latencyMs: result.latencyMs,
            detail: `Live voice-replicated ${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()}`,
          },
          ...prev,
        ]);
        void submitTurn({
          side,
          text: result.originalText,
          existingTranslatedText: result.translatedText,
          mode: "live-voice",
        });
      },
      onError: (message) => {
        liveSessionRef.current = null;
        setLiveSide(null);
        setLiveStatus("idle");
        setErrorBanner(
          `${message} You can continue seamlessly using the typed bar or Rehearsal turns.`,
        );
      },
    });

    liveSessionRef.current = session;
    try {
      await session.start({
        side,
        sourceLang,
        targetLang,
        glossaryContext: activeScenario?.context ?? title,
        customApiKey: customApiKey.trim() || undefined,
      });
    } catch (err) {
      liveSessionRef.current = null;
      setLiveSide(null);
      setLiveStatus("idle");
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Microphone or live voice session unavailable.",
      );
    }
  };

  const handleResolveGuard = async (termId: string, optionId: string) => {
    if (!ensureApiKeyAvailable()) return;
    setResolvingKey(`${termId}:${optionId}`);
    setErrorBanner(null);
    setSavedAccordId(null);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (customApiKey.trim()) {
        headers["x-gemini-api-key"] = customApiKey.trim();
      }

      const response = await fetch("/api/accord/resolve", {
        method: "POST",
        headers,
        body: JSON.stringify({
          termId,
          optionId,
          partyALang,
          partyBLang,
          utterances: utterances.map((u) => ({ ...u, audioBase64: undefined })),
          terms,
        }),
      });

      const payload = (await response.json()) as {
        terms?: BilingualTerm[];
        audit?: CalibratedAudit;
        telemetry?: TelemetryEntry;
        error?: string;
      };

      if (!response.ok || !payload.terms || !payload.audit) {
        throw new Error(payload.error || "Failed to re-verify resolved term.");
      }

      setTerms(payload.terms);
      setAudit(payload.audit);
      if (payload.telemetry) {
        setTelemetry((prev) => [payload.telemetry!, ...prev].slice(0, 24));
      }

      void broadcastRoomState({
        terms: payload.terms,
        audit: payload.audit,
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Resolution failed.");
    } finally {
      setResolvingKey(null);
    }
  };

  const selectScenario = (nextId: string) => {
    liveSessionRef.current?.cancel();
    liveSessionRef.current = null;
    setLiveSide(null);
    setLiveStatus("idle");
    setErrorBanner(null);
    setSavedAccordId(null);
    setUtterances([]);
    setTerms([]);
    setAudit(null);
    setPeakRisk(0);
    setRehearsalStep(0);

    if (nextId === "custom") {
      setScenarioId("custom");
      setTitle("Custom Cross-Language Negotiation");
      setPartyAName("Party A");
      setPartyBName("Party B");
      return;
    }

    const sc = getScenarioById(nextId);
    setScenarioId(sc.id);
    setTitle(sc.title);
    setPartyAName(sc.partyAName);
    setPartyBName(sc.partyBName);
    setPartyALang(sc.partyALang);
    setPartyBLang(sc.partyBLang);
  };

  const playNextRehearsalTurn = async () => {
    if (!activeScenario) return;
    const nextTurn = activeScenario.turns[rehearsalStep];
    if (!nextTurn) return;
    setRehearsalStep((s) => s + 1);
    await submitTurn({
      side: nextTurn.side,
      text: nextTurn.text,
      mode: "rehearsal",
    });
  };

  const handleSaveToArchive = async () => {
    setSavingToArchive(true);
    setArchiveError(null);
    setAuthFallbackUrl(null);
    try {
      const summaryA = terms.map((t) => `${t.titleA}: ${t.valueA}`).join(" · ") || title;
      const summaryB = terms.map((t) => `${t.titleB}: ${t.valueB}`).join(" · ") || title;
      const ambiguitiesCaught = terms.filter((t) => Boolean(t.guard)).length;
      const residual = audit?.overallRisk ?? 0.08;

      const docId = await saveVerifiedAccord({
        title,
        partyALang,
        partyBLang,
        scenarioId,
        summaryA,
        summaryB,
        termsCount: terms.length,
        ambiguitiesCaught,
        riskBefore: Number(Math.max(peakRisk, residual).toFixed(3)),
        riskAfter: Number(residual.toFixed(3)),
        termsJson: JSON.stringify(terms),
        createdAt: new Date().toISOString(),
      });
      setSavedAccordId(docId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isPopupIssue =
        message.includes("popup-blocked") ||
        message.includes("popup-closed") ||
        message.includes("cancelled-popup") ||
        message.includes("unauthorized-domain") ||
        (typeof window !== "undefined" && window.self !== window.top);
      if (isPopupIssue && typeof window !== "undefined") {
        setAuthFallbackUrl(window.location.href);
      }
      setArchiveError(message);
    } finally {
      setSavingToArchive(false);
    }
  };

  const handleSignInOnly = async () => {
    setArchiveError(null);
    setAuthFallbackUrl(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (typeof window !== "undefined") {
        setAuthFallbackUrl(window.location.href);
      }
      setArchiveError(message);
    }
  };

  const activeGuards = useMemo(
    () => terms.filter((t) => t.status === "disputed" && t.guard && !t.guard.resolvedOptionId),
    [terms],
  );
  const resolvedGuards = useMemo(
    () => terms.filter((t) => t.guard?.resolvedOptionId),
    [terms],
  );
  const nextRehearsalTurn = activeScenario?.turns[rehearsalStep] ?? null;
  const currentRiskPct = audit ? Math.round(audit.overallRisk * 100) : 0;
  const peakRiskPct = Math.round(Math.max(peakRisk, audit?.overallRisk ?? 0) * 100);

  return (
    <div className="flex min-h-screen flex-col bg-[#090B0E] text-stone-100">
      {/* Studio Masthead Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#090B0E]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/30 bg-gradient-to-br from-amber-300/20 to-emerald-400/15">
              <ShieldCheck className="h-4.5 w-4.5 text-amber-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-xl font-medium tracking-tight text-stone-50">
                  AccordLive
                </h1>
                <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-400 sm:inline">
                  Room {roomId || "······"}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Live cross-language negotiation table · Misunderstanding Guard
              </p>
            </div>
          </div>

          {/* Scenario Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choose negotiation scenario"
              value={scenarioId}
              onChange={(e) => selectScenario(e.target.value)}
              className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-stone-100 outline-none transition hover:border-white/25 focus:border-amber-300/60"
            >
              {NEGOTIATION_SCENARIOS.map((sc) => (
                <option key={sc.id} value={sc.id} className="bg-[#11151C] text-stone-100">
                  {sc.title} ({sc.partyALang.toUpperCase()} ↔ {sc.partyBLang.toUpperCase()})
                </option>
              ))}
              <option value="custom" className="bg-[#11151C] text-stone-100">
                Blank Custom Room
              </option>
            </select>

            <button
              type="button"
              onClick={() => setVoiceOutputEnabled((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
              title="Toggle translated voice playback"
            >
              {voiceOutputEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span className="hidden md:inline">Voice</span>
            </button>

            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-sky-400/40 hover:text-white"
            >
              <Users className="h-3.5 w-3.5 text-sky-300" />
              <span className="hidden sm:inline">2-Device</span>
            </button>

            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-emerald-400/40 hover:text-white"
            >
              <Archive className="h-3.5 w-3.5 text-emerald-300" />
              <span className="hidden sm:inline">Archive</span>
              {archivedAccords.length > 0 && (
                <span className="rounded-full bg-emerald-500/20 px-1.5 font-mono text-[10px] text-emerald-300">
                  {archivedAccords.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTraceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              <Activity className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden lg:inline">Audit Trace</span>
            </button>

            <button
              type="button"
              onClick={() => setKeyModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                serverKeyConfigured || customApiKey
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400/60"
                  : "border-amber-400/45 bg-amber-500/15 text-amber-200 hover:border-amber-300"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {serverKeyConfigured ? "Key Ready" : customApiKey ? "Custom Key" : "API Key"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Error / Alert Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="mx-auto mt-3 flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6"
        >
          <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-950/35 px-4 py-2.5 text-xs text-rose-100">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded-lg p-1 text-rose-300 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split-Table Negotiation Surface */}
      <main className="mx-auto grid w-full max-w-[1480px] flex-1 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,1.25fr)_minmax(0,1fr)]">
        {/* LEFT WING — PARTY A */}
        <section
          className={`flex flex-col rounded-3xl border bg-[#10141B]/90 p-4 transition ${
            liveSide === "A"
              ? "border-emerald-400/50 shadow-[0_0_40px_rgba(16,185,129,0.12)]"
              : "border-white/[0.07]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-300/90">
                Party A · Seller / Host
              </p>
              <h2 className="font-serif text-lg font-medium text-stone-50">
                {partyAName}
              </h2>
            </div>
            <select
              aria-label="Party A language"
              value={partyALang}
              onChange={(e) => setPartyALang(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-1 text-xs text-stone-200 outline-none focus:border-emerald-400/60"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-[#11151C]">
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3">
            <AcousticRibbon
              level={levelA}
              active={liveSide === "A" || levelA > 0.05}
              tone="emerald"
              label={
                liveSide === "A"
                  ? liveStatus === "connecting"
                    ? "Connecting..."
                    : "Listening Live"
                  : levelA > 0.05
                    ? "Receiving Voice"
                    : langLabel(partyALang)
              }
            />
          </div>

          {/* Speak Live Button */}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={processingSide !== null || (liveSide === "B")}
              onClick={() => void toggleLiveMic("A")}
              className={`flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold transition ${
                liveSide === "A"
                  ? "bg-rose-500 text-white hover:bg-rose-400"
                  : "bg-emerald-400 text-stone-950 hover:bg-emerald-300 disabled:opacity-50"
              }`}
            >
              {liveSide === "A" ? (
                <>
                  <MicOff className="h-4 w-4" />
                  Stop & Translate to {langLabel(partyBLang)}
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Speak in {langLabel(partyALang)}
                </>
              )}
            </button>
          </div>

          {liveSide === "A" && (liveInputTranscript || liveOutputTranscript) && (
            <div className="mt-2.5 rounded-xl border border-emerald-400/25 bg-emerald-950/25 p-2.5 text-xs">
              <p className="text-stone-100">{liveInputTranscript || "..."}</p>
              {liveOutputTranscript && (
                <p className="mt-1 text-sky-200/85">→ {liveOutputTranscript}</p>
              )}
            </div>
          )}

          {/* Party A Utterance Stream */}
          <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: "48vh" }}>
            {utterances.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.08] p-4 text-xs leading-relaxed text-zinc-400">
                <p className="font-medium text-stone-200">
                  {activeScenario ? activeScenario.subtitle : "Ready for live speech"}
                </p>
                <p className="mt-1.5">
                  {activeScenario
                    ? activeScenario.context
                    : "Click Speak to stream real-time voice-replicated translation, or type a proposal below."}
                </p>
              </div>
            ) : (
              utterances.map((u) => {
                const isOwn = u.side === "A";
                const textInPartyALang = isOwn ? u.originalText : u.translatedText;
                const secondary = isOwn ? u.translatedText : u.originalText;
                return (
                  <div
                    key={u.id}
                    className={`rounded-2xl border p-3 text-xs leading-relaxed ${
                      isOwn
                        ? "border-emerald-400/20 bg-emerald-500/[0.07] text-stone-100"
                        : "border-white/[0.06] bg-white/[0.025] text-stone-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      <span className={isOwn ? "text-emerald-300" : "text-sky-300"}>
                        {isOwn ? `${partyAName} (Spoken)` : `${partyBName} (Interpreted)`}
                      </span>
                      <span>{u.mode === "live-voice" ? "LIVE VOICE" : "RUNTIME"}</span>
                    </div>
                    <p className="mt-1.5 text-[13px] text-stone-100">{textInPartyALang}</p>
                    <p className="mt-1.5 border-t border-white/[0.06] pt-1.5 text-[11px] text-zinc-400">
                      {isOwn ? `${langLabel(partyBLang)}: ` : `Original: `}
                      {secondary}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Type Bar for Party A */}
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftA.trim()) return;
              const text = draftA;
              setDraftA("");
              void submitTurn({ side: "A", text, mode: "typed" });
            }}
          >
            <input
              value={draftA}
              onChange={(e) => setDraftA(e.target.value)}
              disabled={processingSide !== null}
              placeholder={`Type in ${langLabel(partyALang)}...`}
              className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-stone-100 placeholder:text-zinc-500 outline-none focus:border-emerald-400/50"
            />
            <button
              type="submit"
              disabled={processingSide !== null || !draftA.trim()}
              className="rounded-xl border border-white/10 bg-white/[0.06] p-2 text-stone-200 transition hover:bg-white/15 disabled:opacity-40"
              aria-label="Send Party A statement"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>

        {/* CENTER STAGE — THE LIVING ACCORD STRIP & DISPUTE GUARD */}
        <section className="flex flex-col rounded-3xl border border-white/[0.09] bg-[#12161F] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
          {/* Calibrated Risk Horizon */}
          <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                  Calibrated Misunderstanding Risk
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    className={`font-mono text-2xl font-semibold ${
                      !audit
                        ? "text-zinc-500"
                        : currentRiskPct >= 60
                          ? "text-amber-300"
                          : currentRiskPct >= 35
                            ? "text-sky-300"
                            : "text-emerald-300"
                    }`}
                  >
                    {audit ? `${currentRiskPct}%` : "—"}
                  </span>
                  {audit && peakRiskPct > currentRiskPct + 8 && (
                    <span className="font-mono text-[11px] text-emerald-300">
                      ↓ from {peakRiskPct}% peak
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right">
                <p className="text-xs font-semibold text-stone-100">
                  {audit ? audit.readinessLabel : "Awaiting First Turn"}
                </p>
                <button
                  type="button"
                  disabled={!audit}
                  onClick={() => setSignalsExpanded((v) => !v)}
                  className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 underline-offset-4 hover:text-stone-200 hover:underline disabled:no-underline disabled:opacity-50"
                >
                  {audit
                    ? signalsExpanded
                      ? "Hide 5 calibrated signals"
                      : `Readiness ${audit.readinessScore}/5 · Inspect signals`
                    : "Zero-output calibrated audit"}
                </button>
              </div>
            </div>

            {/* Smooth Risk Horizon Bar */}
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  currentRiskPct >= 60
                    ? "bg-gradient-to-r from-amber-400 to-rose-400"
                    : currentRiskPct >= 35
                      ? "bg-gradient-to-r from-sky-400 to-amber-300"
                      : "bg-gradient-to-r from-emerald-400 to-teal-300"
                }`}
                style={{ width: `${audit ? Math.max(4, currentRiskPct) : 0}%` }}
              />
            </div>

            {/* Expandable Calibrated Probability Signals */}
            {signalsExpanded && audit && (
              <div className="mt-3 space-y-1.5 border-t border-white/[0.07] pt-3">
                {audit.signals.map((sig) => (
                  <div
                    key={sig.key}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-zinc-300">{sig.label}</span>
                    <div className="flex items-center gap-2 font-mono">
                      <span
                        className={
                          sig.triggered ? "text-amber-300" : "text-emerald-300/90"
                        }
                      >
                        P={Math.round(sig.probability * 100)}%
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        (c={Math.round(sig.confidence * 100)}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Living Accord Cards & Dispute Guard */}
          <div
            className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1"
            style={{ maxHeight: "52vh" }}
          >
            {processingSide && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-100">
                <Sparkles className="h-4 w-4 animate-pulse text-amber-300" />
                Compiling bilingual terms & running calibrated misunderstanding audit…
              </div>
            )}

            {/* Active Dispute Guards pinned first */}
            {activeGuards.map((term) => (
              <DisputeGuardCard
                key={term.id}
                term={term}
                partyALangLabel={langLabel(partyALang)}
                partyBLangLabel={langLabel(partyBLang)}
                resolvingOptionId={resolvingKey}
                onResolve={handleResolveGuard}
              />
            ))}

            {/* Bilingual Term Chips */}
            {terms.length === 0 && !processingSide ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] px-6 py-10 text-center">
                <ShieldAlert className="h-7 w-7 text-amber-300/70" />
                <h3 className="mt-3 font-serif text-lg text-stone-100">
                  The Living Accord Table
                </h3>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-zinc-400">
                  As either party speaks, binding obligations appear here side by
                  side in both languages. Any hidden translation trap triggers
                  Dispute Guard before you agree.
                </p>
                {nextRehearsalTurn && (
                  <button
                    type="button"
                    onClick={() => void playNextRehearsalTurn()}
                    className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-amber-300 px-5 py-2.5 text-xs font-semibold text-stone-950 shadow-[0_0_24px_rgba(251,191,36,0.25)] transition hover:bg-amber-200"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Start Rehearsal · Play Turn 1 ({nextRehearsalTurn.speakerName})
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {terms
                  .filter((t) => !activeGuards.some((g) => g.id === t.id))
                  .map((term) => (
                    <article
                      key={term.id}
                      className={`rounded-2xl border p-3.5 transition ${
                        term.status === "locked"
                          ? "border-emerald-500/30 bg-emerald-950/[0.16]"
                          : "border-white/[0.07] bg-white/[0.025]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                          {term.category}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                            term.status === "locked"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-white/10 text-zinc-300"
                          }`}
                        >
                          {term.status === "locked" && (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {term.status}
                        </span>
                      </div>

                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-semibold text-emerald-200/90">
                            {term.titleA}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-stone-200">
                            {term.valueA}
                          </p>
                        </div>
                        <div className="border-t border-white/[0.06] pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                          <p className="text-[11px] font-semibold text-sky-200/90">
                            {term.titleB}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-stone-200">
                            {term.valueB}
                          </p>
                        </div>
                      </div>
                    </article>
                  ))}

                {resolvedGuards.length > 0 && (
                  <p className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300/80">
                    ✓ {resolvedGuards.length} ambiguity trap
                    {resolvedGuards.length > 1 ? "s" : ""} intercepted & locked
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Center Footer Controls */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3.5">
            <button
              type="button"
              onClick={() => selectScenario(scenarioId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <button
              type="button"
              disabled={terms.length === 0}
              onClick={() => setMemoOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-950 transition hover:bg-white disabled:opacity-40"
            >
              <FileCheck2 className="h-4 w-4" />
              {activeGuards.length > 0
                ? `Review Memo (${activeGuards.length} guard open)`
                : "Lock & Export Verified Accord"}
            </button>
          </div>
        </section>

        {/* RIGHT WING — PARTY B */}
        <section
          className={`flex flex-col rounded-3xl border bg-[#10141B]/90 p-4 transition ${
            liveSide === "B"
              ? "border-sky-400/50 shadow-[0_0_40px_rgba(56,189,248,0.12)]"
              : "border-white/[0.07]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-sky-300/90">
                Party B · Buyer / Client
              </p>
              <h2 className="font-serif text-lg font-medium text-stone-50">
                {partyBName}
              </h2>
            </div>
            <select
              aria-label="Party B language"
              value={partyBLang}
              onChange={(e) => setPartyBLang(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-1 text-xs text-stone-200 outline-none focus:border-sky-400/60"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-[#11151C]">
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3">
            <AcousticRibbon
              level={levelB}
              active={liveSide === "B" || levelB > 0.05}
              tone="sky"
              label={
                liveSide === "B"
                  ? liveStatus === "connecting"
                    ? "Connecting..."
                    : "Listening Live"
                  : levelB > 0.05
                    ? "Translated Voice"
                    : langLabel(partyBLang)
              }
            />
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={processingSide !== null || liveSide === "A"}
              onClick={() => void toggleLiveMic("B")}
              className={`flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold transition ${
                liveSide === "B"
                  ? "bg-rose-500 text-white hover:bg-rose-400"
                  : "bg-sky-400 text-stone-950 hover:bg-sky-300 disabled:opacity-50"
              }`}
            >
              {liveSide === "B" ? (
                <>
                  <MicOff className="h-4 w-4" />
                  Stop & Translate to {langLabel(partyALang)}
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Speak in {langLabel(partyBLang)}
                </>
              )}
            </button>
          </div>

          {liveSide === "B" && (liveInputTranscript || liveOutputTranscript) && (
            <div className="mt-2.5 rounded-xl border border-sky-400/25 bg-sky-950/25 p-2.5 text-xs">
              <p className="text-stone-100">{liveInputTranscript || "..."}</p>
              {liveOutputTranscript && (
                <p className="mt-1 text-emerald-200/85">→ {liveOutputTranscript}</p>
              )}
            </div>
          )}

          {/* Party B Utterance Stream */}
          <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: "48vh" }}>
            {utterances.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.08] p-4 text-xs leading-relaxed text-zinc-400">
                <p className="font-medium text-stone-200">
                  Real-time interpreted feed ({langLabel(partyBLang)})
                </p>
                <p className="mt-1.5">
                  Everything {partyAName} says in {langLabel(partyALang)} arrives
                  here in {langLabel(partyBLang)} with preserved vocal timbre and
                  verified deal terms.
                </p>
              </div>
            ) : (
              utterances.map((u) => {
                const isOwn = u.side === "B";
                const textInPartyBLang = isOwn ? u.originalText : u.translatedText;
                const secondary = isOwn ? u.translatedText : u.originalText;
                return (
                  <div
                    key={u.id}
                    className={`rounded-2xl border p-3 text-xs leading-relaxed ${
                      isOwn
                        ? "border-sky-400/20 bg-sky-500/[0.07] text-stone-100"
                        : "border-white/[0.06] bg-white/[0.025] text-stone-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      <span className={isOwn ? "text-sky-300" : "text-emerald-300"}>
                        {isOwn ? `${partyBName} (Spoken)` : `${partyAName} (Interpreted)`}
                      </span>
                      <span>{u.mode === "live-voice" ? "LIVE VOICE" : "RUNTIME"}</span>
                    </div>
                    <p className="mt-1.5 text-[13px] text-stone-100">{textInPartyBLang}</p>
                    <p className="mt-1.5 border-t border-white/[0.06] pt-1.5 text-[11px] text-zinc-400">
                      {isOwn ? `${langLabel(partyALang)}: ` : `Original: `}
                      {secondary}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Type Bar for Party B */}
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftB.trim()) return;
              const text = draftB;
              setDraftB("");
              void submitTurn({ side: "B", text, mode: "typed" });
            }}
          >
            <input
              value={draftB}
              onChange={(e) => setDraftB(e.target.value)}
              disabled={processingSide !== null}
              placeholder={`Type in ${langLabel(partyBLang)}...`}
              className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-stone-100 placeholder:text-zinc-500 outline-none focus:border-sky-400/50"
            />
            <button
              type="submit"
              disabled={processingSide !== null || !draftB.trim()}
              className="rounded-xl border border-white/10 bg-white/[0.06] p-2 text-stone-200 transition hover:bg-white/15 disabled:opacity-40"
              aria-label="Send Party B statement"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      </main>

      {/* Floating Solo Rehearsal Dock (for judges without a mic or testing solo) */}
      {activeScenario && nextRehearsalTurn && (
        <div className="sticky bottom-3 z-20 mx-auto w-full max-w-3xl px-4 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/30 bg-[#141821]/95 px-4 py-3 shadow-[0_16px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-amber-300">
                Guided Rehearsal · Turn {rehearsalStep + 1} of {activeScenario.turns.length} (
                {nextRehearsalTurn.speakerName})
              </p>
              <p className="mt-0.5 truncate text-xs text-zinc-300">
                “{nextRehearsalTurn.text}”
              </p>
            </div>
            <button
              type="button"
              disabled={processingSide !== null || liveSide !== null}
              onClick={() => void playNextRehearsalTurn()}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-amber-300 px-4 py-2 text-xs font-semibold text-stone-950 transition hover:bg-amber-200 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {processingSide ? "Running..." : `Play Turn ${rehearsalStep + 1}`}
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <AccordMemoModal
        open={memoOpen}
        title={title}
        partyAName={partyAName}
        partyBName={partyBName}
        partyALangLabel={langLabel(partyALang)}
        partyBLangLabel={langLabel(partyBLang)}
        terms={terms}
        audit={audit}
        peakRisk={peakRisk}
        savingToArchive={savingToArchive}
        savedAccordId={savedAccordId}
        authFallbackUrl={authFallbackUrl}
        archiveError={archiveError}
        onClose={() => setMemoOpen(false)}
        onSaveArchive={handleSaveToArchive}
      />

      <InviteRoomModal
        open={inviteOpen}
        roomId={roomId}
        connected={roomSyncConnected}
        onClose={() => setInviteOpen(false)}
      />

      {/* API Key Settings Modal */}
      {keyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Gemini API Key Settings"
        >
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#10141B] p-6 text-stone-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-amber-300">
                  Runtime Connection
                </p>
                <h2 className="mt-1 font-serif text-2xl font-medium">
                  Gemini API Key
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setKeyModalOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              {serverKeyConfigured
                ? "This deployment already has a server Gemini API key active. You may optionally override it for this browser session."
                : "Enter a Google AI Studio Gemini API key (free tier works for all models). Your key stays in sessionStorage only and is never stored on disk."}
            </p>

            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="AIza..."
              className="mt-4 w-full rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 font-mono text-xs text-stone-100 outline-none focus:border-amber-300/60"
            />

            <div className="mt-4 flex items-center justify-end gap-2">
              {customApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.removeItem("accordlive_gemini_key");
                    setCustomApiKey("");
                    setKeyDraft("");
                  }}
                  className="rounded-xl border border-white/10 px-3.5 py-2 text-xs text-zinc-300 hover:text-white"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const trimmed = keyDraft.trim();
                  if (trimmed) {
                    sessionStorage.setItem("accordlive_gemini_key", trimmed);
                    setCustomApiKey(trimmed);
                    setErrorBanner(null);
                  }
                  setKeyModalOpen(false);
                }}
                className="rounded-xl bg-amber-300 px-4 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-200"
              >
                Save for Session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Live Audit Trace Drawer */}
      {traceOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0E1218] p-5 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-amber-300">
                  Runtime Verification
                </p>
                <h2 className="font-serif text-xl">Live Model Audit Trace</h2>
              </div>
              <button
                type="button"
                onClick={() => setTraceOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto">
              {telemetry.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No runtime calls recorded yet. Play a rehearsal turn or speak
                  into either side to inspect live latencies and models.
                </p>
              ) : (
                telemetry.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-amber-300">{entry.model}</span>
                      <span className="text-zinc-400">{entry.latencyMs} ms</span>
                    </div>
                    <p className="mt-1 text-stone-200">{entry.detail}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Cloud Archive Drawer */}
      {archiveOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0E1218] p-5 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-emerald-300">
                  Verified Deal History
                </p>
                <h2 className="font-serif text-xl">Saved Accords</h2>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                className="rounded-full border border-white/10 p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
              {!user ? (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 text-center">
                  <p className="text-xs leading-relaxed text-zinc-300">
                    Sign in with Google to save verified bilingual accords and
                    revisit your deal history across devices.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSignInOnly()}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-950 hover:bg-white"
                  >
                    Sign in with Google
                  </button>
                  {authFallbackUrl && (
                    <p className="mt-3 text-[11px] text-amber-200">
                      <a
                        href={authFallbackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline"
                      >
                        Open in Browser to Sign In
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs">
                    <span className="truncate text-zinc-300">{user.email}</span>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>

                  {archivedAccords.length === 0 ? (
                    <p className="text-xs text-zinc-400">
                      No archived accords yet. Lock a negotiation and save it
                      from the Verified Memo view.
                    </p>
                  ) : (
                    archivedAccords.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-stone-100">{item.title}</h3>
                          <span className="font-mono text-[10px] text-emerald-300">
                            {Math.round(item.riskBefore * 100)}% →{" "}
                            {Math.round(item.riskAfter * 100)}%
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          {item.partyALang} ↔ {item.partyBLang} · {item.termsCount} terms ·{" "}
                          {item.ambiguitiesCaught} guards caught
                        </p>
                        <p className="mt-2 line-clamp-2 text-zinc-300">{item.summaryB}</p>
                      </article>
                    ))
                  )}
                </>
              )}

              {archiveError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-3 text-xs text-rose-200"
                >
                  {archiveError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
