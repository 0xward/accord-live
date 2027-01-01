"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  Activity,
  Archive,
  ChevronDown,
  ChevronUp,
  FileText,
  HelpCircle,
  ImagePlus,
  Mic,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Upload,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
} from "lucide-react";
import AccordLogo from "./AccordLogo";
import AcousticRibbon from "./AcousticRibbon";
import AccordMemoModal from "./AccordMemoModal";
import CraftLightboxModal, { type LightboxImageData } from "./CraftLightboxModal";
import DisputeGuardCard from "./DisputeGuardCard";
import DriftRiskDial from "./DriftRiskDial";
import HowItWorksModal from "./HowItWorksModal";
import InviteRoomModal from "./InviteRoomModal";
import LanguageFlag, { getPartyInitials } from "./LanguageFlag";
import SpokenRecordPanel from "./SpokenRecordPanel";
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
  type CounterOfferDraft,
  type CounterOfferStance,
  type FinancialExposure,
  type PartySide,
  type ReferenceDocument,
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

export default function AccordStage() {
  const initialScenario = NEGOTIATION_SCENARIOS[0];

  // Room & scenario state
  const [roomId, setRoomId] = useState<string>("");
  const [activeDeviceSide, setActiveDeviceSide] = useState<PartySide | "BOTH">("BOTH");
  const [scenarioId, setScenarioId] = useState<string>(initialScenario.id);
  const [title, setTitle] = useState<string>(initialScenario.title);
  const [partyAName, setPartyAName] = useState<string>(initialScenario.partyAName);
  const [partyBName, setPartyBName] = useState<string>(initialScenario.partyBName);
  const [partyARole, setPartyARole] = useState<string>(initialScenario.partyARole);
  const [partyBRole, setPartyBRole] = useState<string>(initialScenario.partyBRole);
  const [partyALang, setPartyALang] = useState<string>(initialScenario.partyALang);
  const [partyBLang, setPartyBLang] = useState<string>(initialScenario.partyBLang);
  const [rehearsalStep, setRehearsalStep] = useState<number>(0);

  // Conversation, Reference Document, Financial Exposure & Accord state
  const [referenceDocument, setReferenceDocument] = useState<ReferenceDocument | null>(
    initialScenario.referenceDocument,
  );
  const [docExpanded, setDocExpanded] = useState<boolean>(false);
  const [ingestingDoc, setIngestingDoc] = useState<boolean>(false);
  const [utterances, setUtterances] = useState<Utterance[]>([]);
  const [terms, setTerms] = useState<BilingualTerm[]>([]);
  const [audit, setAudit] = useState<CalibratedAudit | null>(null);
  const [exposure, setExposure] = useState<FinancialExposure | null>(null);
  const [peakRisk, setPeakRisk] = useState<number>(0);
  const [protectedAmount, setProtectedAmount] = useState<number>(0);
  const [telemetry, setTelemetry] = useState<TelemetryEntry[]>([]);
  const [counterDrafts, setCounterDrafts] = useState<Record<string, CounterOfferDraft>>({});
  const [draftingCounterKey, setDraftingCounterKey] = useState<string | null>(null);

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
  const [processingElapsed, setProcessingElapsed] = useState<number>(0);
  const [enrichingTurn, setEnrichingTurn] = useState<boolean>(false);
  const [resolvingKey, setResolvingKey] = useState<string | null>(null);
  const [playingUtteranceId, setPlayingUtteranceId] = useState<string | null>(null);
  const [highlightedClauseId, setHighlightedClauseId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Drawers & Modals
  const [memoOpen, setMemoOpen] = useState<boolean>(false);
  const [inviteOpen, setInviteOpen] = useState<boolean>(false);
  const [traceOpen, setTraceOpen] = useState<boolean>(false);
  const [archiveOpen, setArchiveOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [helpTab, setHelpTab] = useState<"guide" | "drift">("guide");
  const [lightboxImage, setLightboxImage] = useState<LightboxImageData | null>(null);
  const [keyModalOpen, setKeyModalOpen] = useState<boolean>(false);
  const [signalsExpanded, setSignalsExpanded] = useState<boolean>(false);

  // API key & sync status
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

  const [customProductImage, setCustomProductImage] = useState<string | null>(null);

  const liveSessionRef = useRef<LiveTranslateSession | null>(null);
  const suppressSyncRef = useRef<boolean>(false);
  const sessionTokenRef = useRef<number>(0);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const productPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roomChannelRef = useRef<BroadcastChannel | null>(null);
  const latestSnapshotRef = useRef<RoomSnapshot | null>(null);

  const activeScenario = useMemo(
    () => (scenarioId === "custom" ? null : getScenarioById(scenarioId)),
    [scenarioId],
  );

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

  useEffect(() => {
    if (!processingSide) {
      setProcessingElapsed(0);
      return;
    }
    const startedAt = Date.now();
    const interval = setInterval(() => {
      setProcessingElapsed((Date.now() - startedAt) / 1000);
    }, 100);
    return () => clearInterval(interval);
  }, [processingSide]);

  useEffect(() => {
    if (!traceOpen && !archiveOpen && !keyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTraceOpen(false);
        setArchiveOpen(false);
        setKeyModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [traceOpen, archiveOpen, keyModalOpen]);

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

  const applyIncomingSnapshot = useCallback(
    (snapshot: RoomSnapshot) => {
      if (
        snapshot.utterances.length === 0 &&
        snapshot.terms.length === 0 &&
        !snapshot.referenceDocument &&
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
      if (snapshot.scenarioId === "custom") {
        setPartyARole("Exporter / Origin");
        setPartyBRole("Overseas Buyer");
      } else {
        const sc = getScenarioById(snapshot.scenarioId);
        setPartyARole(sc.partyARole);
        setPartyBRole(sc.partyBRole);
      }
      if (snapshot.referenceDocument !== undefined) {
        setReferenceDocument(snapshot.referenceDocument);
      }
      setUtterances((prev) => {
        const localAudioById = new Map(
          prev
            .filter((u) => Boolean(u.audioBase64))
            .map((u) => [
              u.id,
              { audioBase64: u.audioBase64, audioMimeType: u.audioMimeType },
            ]),
        );
        return snapshot.utterances.map((u) => {
          if (u.audioBase64) return u;
          const localAudio = localAudioById.get(u.id);
          return localAudio ? { ...u, ...localAudio } : u;
        });
      });
      setTerms(snapshot.terms);
      setAudit(snapshot.audit);
      if (snapshot.exposure !== undefined) {
        setExposure(snapshot.exposure);
      }
      setPeakRisk(snapshot.peakRisk);
      setProtectedAmount(snapshot.protectedAmount ?? 0);
      setTimeout(() => {
        suppressSyncRef.current = false;
      }, 120);
    },
    [activeDeviceSide],
  );

  // Keep a lightweight current snapshot ref for instant BroadcastChannel sync handshakes
  useEffect(() => {
    if (!roomId) return;
    latestSnapshotRef.current = {
      roomId,
      title,
      partyALang,
      partyBLang,
      partyAName,
      partyBName,
      scenarioId,
      referenceDocument,
      utterances: utterances.map((u) => ({
        ...u,
        audioBase64: undefined,
        audioMimeType: undefined,
      })),
      terms,
      audit,
      exposure,
      peakRisk,
      protectedAmount,
      locked: false,
      updatedAt: new Date().toISOString(),
    };
  }, [
    roomId,
    title,
    partyALang,
    partyBLang,
    partyAName,
    partyBName,
    scenarioId,
    referenceDocument,
    utterances,
    terms,
    audit,
    exposure,
    peakRisk,
    protectedAmount,
  ]);

  useEffect(() => {
    if (!roomId) return;
    const es = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}`);
    es.onopen = () => setRoomSyncConnected(true);
    es.onerror = () => {
      if (!roomChannelRef.current) {
        setRoomSyncConnected(false);
      }
    };
    es.onmessage = (event) => {
      try {
        const snapshot = JSON.parse(event.data) as RoomSnapshot;
        applyIncomingSnapshot(snapshot);
      } catch {
        // Ignore malformed packets.
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(`accordlive-room-${roomId}`);
      roomChannelRef.current = channel;
      setRoomSyncConnected(true);

      channel.onmessage = (event: MessageEvent) => {
        const msg = event.data as
          | { type: "snapshot"; snapshot: RoomSnapshot }
          | { type: "request-sync" }
          | null;
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "snapshot" && msg.snapshot) {
          applyIncomingSnapshot(msg.snapshot);
        } else if (msg.type === "request-sync" && latestSnapshotRef.current) {
          if (
            activeDeviceSide === "BOTH" ||
            latestSnapshotRef.current.utterances.length > 0 ||
            latestSnapshotRef.current.terms.length > 0
          ) {
            channel?.postMessage({
              type: "snapshot",
              snapshot: latestSnapshotRef.current,
            });
          }
        }
      };

      if (activeDeviceSide !== "BOTH") {
        channel.postMessage({ type: "request-sync" });
      }
    }

    return () => {
      es.close();
      channel?.close();
      if (roomChannelRef.current === channel) {
        roomChannelRef.current = null;
      }
      setRoomSyncConnected(false);
    };
  }, [roomId, activeDeviceSide, applyIncomingSnapshot]);

  const broadcastRoomState = useCallback(
    async (override?: Partial<RoomSnapshot>) => {
      if (!roomId || suppressSyncRef.current) return;
      const rawUtterances = override?.utterances ?? utterances;
      const snapshot: RoomSnapshot = {
        roomId,
        title: override?.title ?? title,
        partyALang: override?.partyALang ?? partyALang,
        partyBLang: override?.partyBLang ?? partyBLang,
        partyAName: override?.partyAName ?? partyAName,
        partyBName: override?.partyBName ?? partyBName,
        scenarioId: override?.scenarioId ?? scenarioId,
        referenceDocument:
          override?.referenceDocument !== undefined
            ? override.referenceDocument
            : referenceDocument,
        utterances: rawUtterances.map((u) => ({
          ...u,
          audioBase64: undefined,
          audioMimeType: undefined,
        })),
        terms: override?.terms ?? terms,
        audit: override?.audit !== undefined ? override.audit : audit,
        exposure: override?.exposure !== undefined ? override.exposure : exposure,
        peakRisk: override?.peakRisk ?? peakRisk,
        protectedAmount: override?.protectedAmount ?? protectedAmount,
        locked: override?.locked ?? false,
        updatedAt: new Date().toISOString(),
      };
      latestSnapshotRef.current = snapshot;
      try {
        roomChannelRef.current?.postMessage({ type: "snapshot", snapshot });
      } catch {
        // Ignore closed channel.
      }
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
      referenceDocument,
      utterances,
      terms,
      audit,
      exposure,
      peakRisk,
      protectedAmount,
    ],
  );

  const handleRotateRoomId = useCallback(() => {
    const nextRoom = makeRoomId();
    setRoomId(nextRoom);
    setActiveDeviceSide("BOTH");
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const ensureApiKeyAvailable = useCallback((): boolean => {
    if (serverKeyConfigured !== false || customApiKey.trim().length >= 16) return true;
    setKeyModalOpen(true);
    setErrorBanner("Connect a Gemini API key to activate live voice translation and Dispute Guard.");
    return false;
  }, [serverKeyConfigured, customApiKey]);

  const submitTurn = useCallback(
    async (params: {
      side: PartySide;
      text: string;
      existingTranslatedText?: string;
      mode: "live-voice" | "rehearsal" | "typed";
    }): Promise<boolean> => {
      if (!params.text.trim()) return false;
      if (!ensureApiKeyAvailable()) return false;

      const sessionToken = sessionTokenRef.current;
      setErrorBanner(null);
      setProcessingSide(params.side);
      setSavedAccordId(null);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25_000);

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (customApiKey.trim()) {
          headers["x-gemini-api-key"] = customApiKey.trim();
        }

        const response = await fetch("/api/accord/process-turn", {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            side: params.side,
            dealTitle: title,
            partyALang,
            partyBLang,
            partyAName,
            partyBName,
            utteranceText: params.text.trim(),
            existingTranslatedText: params.existingTranslatedText,
            mode: params.mode,
            synthesizeAudio: voiceOutputEnabled && params.mode !== "live-voice",
            priorUtterances: utterances.map((u) => ({ ...u, audioBase64: undefined })),
            existingTerms: terms,
            referenceDocument,
          }),
        });

        const payload = (await response.json()) as {
          utterance?: Utterance;
          terms?: BilingualTerm[];
          audit?: CalibratedAudit;
          exposure?: FinancialExposure | null;
          needsEnrichment?: { exposure?: boolean; audio?: boolean };
          telemetry?: TelemetryEntry[];
          error?: string;
        };

        if (!response.ok || !payload.utterance || !payload.terms || !payload.audit) {
          throw new Error(payload.error || "Gemini runtime request failed.");
        }

        if (sessionTokenRef.current !== sessionToken) {
          return false;
        }

        const compiledUtteranceForState = payload.utterance;
        const nextUtterances = [...utterances, compiledUtteranceForState];
        const nextPeak = Math.max(peakRisk, payload.audit.overallRisk);
        const nextExposure = payload.exposure !== undefined ? payload.exposure : exposure;

        setUtterances((prev) => [...prev, compiledUtteranceForState]);
        setTerms(payload.terms);
        setAudit(payload.audit);
        if (payload.exposure !== undefined) {
          setExposure(payload.exposure);
        }
        setPeakRisk(nextPeak);
        if (payload.telemetry?.length) {
          setTelemetry((prev) => [...payload.telemetry!, ...prev].slice(0, 24));
        }

        void broadcastRoomState({
          utterances: nextUtterances,
          terms: payload.terms,
          audit: payload.audit,
          exposure: nextExposure,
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

        // Fire non-blocking background enrichment for USD Financial Exposure & Translated TTS Audio
        const wantsExposure = Boolean(payload.needsEnrichment?.exposure);
        const wantsAudio = Boolean(payload.needsEnrichment?.audio);
        if (wantsExposure || wantsAudio) {
          const compiledUtterance = payload.utterance;
          const compiledTerms = payload.terms;
          const compiledAudit = payload.audit;
          setEnrichingTurn(true);
          void (async () => {
            try {
              const enrichRes = await fetch("/api/accord/enrich", {
                method: "POST",
                headers,
                body: JSON.stringify({
                  utteranceId: compiledUtterance.id,
                  side: params.side,
                  targetLang: compiledUtterance.targetLang,
                  translatedText: compiledUtterance.translatedText,
                  dealTitle: title,
                  terms: compiledTerms,
                  referenceDocument,
                  computeExposure: wantsExposure,
                  synthesizeAudio: wantsAudio,
                }),
              });
              if (!enrichRes.ok || sessionTokenRef.current !== sessionToken) return;

              const enriched = (await enrichRes.json()) as {
                utteranceId?: string;
                exposure?: FinancialExposure | null;
                audioBase64?: string | null;
                audioMimeType?: string | null;
                telemetry?: TelemetryEntry[];
              };

              if (sessionTokenRef.current !== sessionToken) return;

              if (enriched.exposure) {
                setExposure(enriched.exposure);
                void broadcastRoomState({
                  utterances: nextUtterances,
                  terms: compiledTerms,
                  audit: compiledAudit,
                  exposure: enriched.exposure,
                  peakRisk: nextPeak,
                });
              }

              if (enriched.audioBase64 && enriched.utteranceId) {
                setUtterances((prev) =>
                  prev.map((u) =>
                    u.id === enriched.utteranceId
                      ? {
                          ...u,
                          audioBase64: enriched.audioBase64 || undefined,
                          audioMimeType: enriched.audioMimeType || "audio/wav",
                        }
                      : u,
                  ),
                );
                if (voiceOutputEnabled) {
                  const targetSetter = params.side === "A" ? setLevelB : setLevelA;
                  void playBase64Audio(
                    enriched.audioBase64,
                    enriched.audioMimeType || "audio/wav",
                    targetSetter,
                  );
                }
              }

              if (enriched.telemetry?.length) {
                setTelemetry((prev) => [...enriched.telemetry!, ...prev].slice(0, 24));
              }
            } catch {
              // Background enrichment is best-effort and never breaks the turn.
            } finally {
              if (sessionTokenRef.current === sessionToken) {
                setEnrichingTurn(false);
              }
            }
          })();
        }

        return true;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          setErrorBanner("Request timed out — please tap again to retry.");
        } else {
          setErrorBanner(err instanceof Error ? err.message : "Failed to process turn.");
        }
        return false;
      } finally {
        clearTimeout(timeoutId);
        setProcessingSide(null);
      }
    },
    [
      ensureApiKeyAvailable,
      customApiKey,
      title,
      partyALang,
      partyBLang,
      partyAName,
      partyBName,
      voiceOutputEnabled,
      utterances,
      terms,
      referenceDocument,
      exposure,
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
          `${message} You may continue seamlessly using the typed line or guided rehearsal.`,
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

  const handleResolveGuard = async (
    termId: string,
    optionId: string,
    custom?: {
      customValueA: string;
      customValueB: string;
      counterUtterance?: Utterance;
    },
  ) => {
    if (!ensureApiKeyAvailable()) return;
    setResolvingKey(`${termId}:${optionId}`);
    setErrorBanner(null);
    setSavedAccordId(null);

    const previousAtRisk = exposure?.atRiskAmount ?? 0;
    const nextUtterances = custom?.counterUtterance
      ? [...utterances, custom.counterUtterance]
      : utterances;

    if (custom?.counterUtterance) {
      setUtterances(nextUtterances);
      if (voiceOutputEnabled && custom.counterUtterance.audioBase64) {
        void playBase64Audio(
          custom.counterUtterance.audioBase64,
          custom.counterUtterance.audioMimeType || "audio/wav",
          setLevelB,
        );
      }
    }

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
          customValueA: custom?.customValueA,
          customValueB: custom?.customValueB,
          dealTitle: title,
          partyALang,
          partyBLang,
          utterances: nextUtterances.map((u) => ({ ...u, audioBase64: undefined })),
          terms,
          referenceDocument,
        }),
      });

      const payload = (await response.json()) as {
        terms?: BilingualTerm[];
        audit?: CalibratedAudit;
        exposure?: FinancialExposure | null;
        telemetry?: TelemetryEntry;
        error?: string;
      };

      if (!response.ok || !payload.terms || !payload.audit) {
        throw new Error(payload.error || "Failed to re-verify resolved term.");
      }

      const nextExposure = payload.exposure !== undefined ? payload.exposure : null;
      const nextAtRisk = nextExposure?.atRiskAmount ?? 0;
      const deltaProtected = Math.max(0, previousAtRisk - nextAtRisk);
      const nextProtected = protectedAmount + deltaProtected;

      setTerms(payload.terms);
      setAudit(payload.audit);
      setExposure(nextExposure);
      setProtectedAmount(nextProtected);
      setCounterDrafts((prev) => {
        const copy = { ...prev };
        delete copy[termId];
        return copy;
      });
      if (payload.telemetry) {
        setTelemetry((prev) => [payload.telemetry!, ...prev].slice(0, 24));
      }

      void broadcastRoomState({
        utterances: nextUtterances,
        terms: payload.terms,
        audit: payload.audit,
        exposure: nextExposure,
        protectedAmount: nextProtected,
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Resolution failed.");
    } finally {
      setResolvingKey(null);
    }
  };

  const handleUploadDocument = async (file: File) => {
    if (!ensureApiKeyAvailable()) return;
    if (file.size > 7 * 1024 * 1024) {
      setErrorBanner("Please upload a commercial document smaller than 7 MB.");
      return;
    }

    setIngestingDoc(true);
    setErrorBanner(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (customApiKey.trim()) {
        headers["x-gemini-api-key"] = customApiKey.trim();
      }

      const isText =
        file.type.startsWith("text/") ||
        file.name.toLowerCase().endsWith(".txt") ||
        file.name.toLowerCase().endsWith(".md");

      let payloadBody: Record<string, string>;
      if (isText) {
        const textContent = await file.text();
        payloadBody = {
          fileName: file.name,
          mimeType: file.type || "text/plain",
          textContent,
        };
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Could not read file."));
          reader.readAsDataURL(file);
        });
        const base64Data = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        payloadBody = {
          fileName: file.name,
          mimeType: file.type || "application/pdf",
          base64Data,
        };
      }

      const response = await fetch("/api/accord/ingest-document", {
        method: "POST",
        headers,
        body: JSON.stringify(payloadBody),
      });

      const payload = (await response.json()) as {
        document?: ReferenceDocument;
        telemetry?: TelemetryEntry;
        error?: string;
      };

      if (!response.ok || !payload.document) {
        throw new Error(payload.error || "Failed to parse commercial document.");
      }

      setReferenceDocument(payload.document);
      setDocExpanded(true);
      if (payload.telemetry) {
        setTelemetry((prev) => [payload.telemetry!, ...prev].slice(0, 24));
      }
      void broadcastRoomState({ referenceDocument: payload.document });
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not ingest reference document.",
      );
    } finally {
      setIngestingDoc(false);
      if (docInputRef.current) {
        docInputRef.current.value = "";
      }
    }
  };

  const handleDraftCounterOffer = async (
    term: BilingualTerm,
    stance: CounterOfferStance,
  ) => {
    if (!ensureApiKeyAvailable()) return;
    setDraftingCounterKey(`${term.id}:${stance}`);
    setErrorBanner(null);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (customApiKey.trim()) {
        headers["x-gemini-api-key"] = customApiKey.trim();
      }

      const response = await fetch("/api/accord/counter-offer", {
        method: "POST",
        headers,
        body: JSON.stringify({
          partyALang,
          partyBLang,
          partyAName,
          partyBName,
          term,
          stance,
          exposure,
          synthesizeAudio: voiceOutputEnabled,
        }),
      });

      const payload = (await response.json()) as {
        draft?: CounterOfferDraft;
        telemetry?: TelemetryEntry;
        error?: string;
      };

      if (!response.ok || !payload.draft) {
        throw new Error(payload.error || "Could not draft diplomatic counter-offer.");
      }

      setCounterDrafts((prev) => ({ ...prev, [term.id]: payload.draft! }));
      if (payload.telemetry) {
        setTelemetry((prev) => [payload.telemetry!, ...prev].slice(0, 24));
      }
      if (voiceOutputEnabled && payload.draft.audioBase64) {
        void playBase64Audio(
          payload.draft.audioBase64,
          payload.draft.audioMimeType || "audio/wav",
          setLevelB,
        );
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Counter-offer generation failed.",
      );
    } finally {
      setDraftingCounterKey(null);
    }
  };

  const handlePlayCounterAudio = (draft: CounterOfferDraft) => {
    if (!draft.audioBase64) return;
    void playBase64Audio(
      draft.audioBase64,
      draft.audioMimeType || "audio/wav",
      setLevelB,
    );
  };

  const handleCommitCounterOffer = async (
    term: BilingualTerm,
    draft: CounterOfferDraft,
  ) => {
    const counterUtterance: Utterance = {
      id: `utt-counter-${Date.now()}`,
      side: "A",
      sourceLang: partyALang,
      targetLang: partyBLang,
      originalText: draft.meaningForOrigin,
      translatedText: draft.spokenForCounterparty,
      timestamp: new Date().toISOString(),
      mode: "counter-offer",
      audioBase64: draft.audioBase64,
      audioMimeType: draft.audioMimeType,
    };

    await handleResolveGuard(term.id, `counter:${draft.stance}`, {
      customValueA: draft.revisedClauseA,
      customValueB: draft.revisedClauseB,
      counterUtterance,
    });
  };

  const selectScenario = (nextId: string) => {
    sessionTokenRef.current += 1;
    setEnrichingTurn(false);
    liveSessionRef.current?.cancel();
    liveSessionRef.current = null;
    setLiveSide(null);
    setLiveStatus("idle");
    setErrorBanner(null);
    setSavedAccordId(null);
    setUtterances([]);
    setTerms([]);
    setAudit(null);
    setExposure(null);
    setPeakRisk(0);
    setProtectedAmount(0);
    setCounterDrafts({});
    setDocExpanded(false);
    setRehearsalStep(0);
    setPlayingUtteranceId(null);
    setHighlightedClauseId(null);

    if (nextId === "custom") {
      setScenarioId("custom");
      setTitle("Untitled Bilateral Accord");
      setPartyAName("Party A");
      setPartyBName("Party B");
      setPartyARole("Exporter / Origin");
      setPartyBRole("Overseas Buyer");
      setReferenceDocument(null);
      void broadcastRoomState({
        scenarioId: "custom",
        title: "Untitled Bilateral Accord",
        partyAName: "Party A",
        partyBName: "Party B",
        referenceDocument: null,
        utterances: [],
        terms: [],
        audit: null,
        exposure: null,
        peakRisk: 0,
        protectedAmount: 0,
      });
      return;
    }

    const sc = getScenarioById(nextId);
    setScenarioId(sc.id);
    setTitle(sc.title);
    setPartyAName(sc.partyAName);
    setPartyBName(sc.partyBName);
    setPartyARole(sc.partyARole);
    setPartyBRole(sc.partyBRole);
    setPartyALang(sc.partyALang);
    setPartyBLang(sc.partyBLang);
    setReferenceDocument(sc.referenceDocument);
    void broadcastRoomState({
      scenarioId: sc.id,
      title: sc.title,
      partyAName: sc.partyAName,
      partyBName: sc.partyBName,
      partyALang: sc.partyALang,
      partyBLang: sc.partyBLang,
      referenceDocument: sc.referenceDocument,
      utterances: [],
      terms: [],
      audit: null,
      exposure: null,
      peakRisk: 0,
      protectedAmount: 0,
    });
  };

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleReplayUtterance = useCallback(async (utterance: Utterance) => {
    if (!utterance.audioBase64) return;
    setPlayingUtteranceId(utterance.id);
    const targetSetter = utterance.side === "A" ? setLevelB : setLevelA;
    try {
      await playBase64Audio(
        utterance.audioBase64,
        utterance.audioMimeType || "audio/wav",
        targetSetter,
      );
    } finally {
      setPlayingUtteranceId((current) => (current === utterance.id ? null : current));
    }
  }, []);

  const handleInspectClause = useCallback((termId: string) => {
    const el = document.getElementById(`clause-${termId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    setHighlightedClauseId(null);
    requestAnimationFrame(() => {
      setHighlightedClauseId(termId);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedClauseId((current) => (current === termId ? null : current));
      }, 980);
    });
  }, []);

  const playNextRehearsalTurn = async () => {
    if (!activeScenario) return;
    const nextTurn = activeScenario.turns[rehearsalStep];
    if (!nextTurn) return;
    const ok = await submitTurn({
      side: nextTurn.side,
      text: nextTurn.text,
      mode: "rehearsal",
    });
    if (ok) {
      setRehearsalStep((s) => s + 1);
    }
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
  const nextRehearsalTurn = activeScenario?.turns[rehearsalStep] ?? null;
  const peakRiskPct = Math.round(Math.max(peakRisk, audit?.overallRisk ?? 0) * 100);

  const activeLotImage = activeScenario ? activeScenario.imageUrl : customProductImage;

  return (
    <div className="paper-grain flex min-h-screen flex-col overflow-x-hidden text-[var(--ink)]">
      {/* =====================================================================
          ZONE 1: DARK CHARCOAL TEAK GALLERY & BRAUN ACOUSTIC STAGE
          High-contrast dark stage inspired by craft audio/gallery studios
         ===================================================================== */}
      <div
        className={`stage-grille border-b-[3px] border-[#11100e] text-[var(--stage-ink)] ${
          memoOpen ? "no-print" : ""
        }`}
      >
        {/* 1A. Quiet Masthead */}
        <header className="border-b border-[var(--stage-rule)] bg-[#141210]/85 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3.5 sm:px-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-2.5">
                <AccordLogo className="h-7 w-7 shrink-0" />
                <h1 className="font-serif text-[25px] leading-none font-medium tracking-[-0.02em] text-[var(--gold)]">
                  AccordLive
                </h1>
              </div>
              <span className="hidden h-3.5 w-px bg-[var(--stage-rule)] sm:inline-block" />
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--stage-muted)]">
                Craft Export &amp; Cross-Border Negotiation Desk
              </p>
            </div>

            <nav
              aria-label="Table controls"
              className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em]"
            >
              <button
                type="button"
                onClick={() => setVoiceOutputEnabled((v) => !v)}
                className="btn-dark-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5"
              >
                {voiceOutputEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#66cf9b]" strokeWidth={1.75} />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[var(--stage-muted)]" strokeWidth={1.75} />
                )}
                <span>Audio: {voiceOutputEnabled ? "On" : "Muted"}</span>
              </button>
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="btn-dark-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5"
              >
                <Users className="h-3.5 w-3.5 text-[var(--gold)]" strokeWidth={1.75} />
                <span>Room {roomId || "······"}</span>
              </button>
              <button
                type="button"
                onClick={() => setArchiveOpen(true)}
                className="btn-dark-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5"
              >
                <Archive className="h-3.5 w-3.5 text-[var(--gold)]" strokeWidth={1.75} />
                <span>Archive{archivedAccords.length > 0 ? ` (${archivedAccords.length})` : ""}</span>
              </button>
              <button
                type="button"
                onClick={() => setTraceOpen(true)}
                className="btn-dark-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5"
              >
                <Activity className="h-3.5 w-3.5 text-[var(--gold)]" strokeWidth={1.75} />
                <span>Trace{telemetry.length > 0 ? ` [${telemetry.length}]` : ""}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHelpTab("guide");
                  setHelpOpen(true);
                }}
                className="btn-dark-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[var(--gold)]" strokeWidth={1.75} />
                <span>How It Works</span>
              </button>
              {(serverKeyConfigured === false || Boolean(customApiKey)) && (
                <button
                  type="button"
                  onClick={() => setKeyModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-semibold ${
                    customApiKey ? "btn-dark-tactile text-[#66cf9b]" : "btn-accent-tactile"
                  }`}
                >
                  {customApiKey ? "Custom Key" : "Connect API Key"}
                </button>
              )}
            </nav>
          </div>
        </header>

        {/* 1B. Clickable Export Lot Gallery Selector (3 Indonesian Craft Showcase Lots + Custom Deal) */}
        <section
          aria-label="Select Export Lot or Start Custom Deal"
          className="border-b border-[var(--stage-rule)]"
        >
          <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-8">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--gold)]">
                Craft Export Desk · Select Lot or Start Custom Deal
              </p>
              <p className="font-mono text-[10px] text-[var(--stage-muted)]">
                Click any lot to load its Pro-Forma Quote &amp; voice table
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {NEGOTIATION_SCENARIOS.map((sc) => {
                const isSelected = scenarioId === sc.id;
                return (
                  <div
                    key={sc.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectScenario(sc.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectScenario(sc.id);
                      }
                    }}
                    className={`lot-card group flex cursor-pointer items-center gap-3 rounded-[4px] border p-2 text-left ${
                      isSelected
                        ? "border-[var(--gold)] bg-[#2a251f] shadow-[0_2px_0_rgba(234,210,154,0.35),0_6px_18px_rgba(0,0,0,0.35)]"
                        : "border-[var(--stage-rule)] bg-[#1f1c19]/90 hover:border-[var(--gold)]/60 hover:bg-[#27231e]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxImage({
                          src: sc.imageUrl,
                          title: sc.title,
                          lotCode: sc.lotCode,
                          origin: sc.origin,
                          specLine: sc.specLine,
                        });
                      }}
                      title={`Zoom photo: ${sc.title}`}
                      aria-label={`Zoom photo of ${sc.title}`}
                      className="group/thumb relative h-16 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-[3px] border border-white/15 bg-[#12110f]"
                    >
                      <img
                        src={sc.imageUrl}
                        alt={sc.title}
                        className="h-full w-full object-cover transition duration-300 group-hover/thumb:scale-110"
                      />
                      <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-[2px] bg-[#141210]/80 text-[var(--gold)] opacity-80 transition group-hover/thumb:bg-[#141210] group-hover/thumb:opacity-100">
                        <ZoomIn className="h-3 w-3" strokeWidth={2} />
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em]">
                        <span className={isSelected ? "font-semibold text-[var(--gold)]" : "text-[var(--stage-muted)]"}>
                          {sc.lotCode}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[var(--stage-rule)] bg-[#161412]/70 px-1.5 py-0.5 text-[9px] text-[var(--stage-ink)]">
                          <LanguageFlag code={sc.partyALang} className="h-[8.5px] w-[12px]" />
                          <span>{sc.partyALang.toUpperCase()}</span>
                          <span className="text-[var(--stage-muted)]">⇄</span>
                          <LanguageFlag code={sc.partyBLang} className="h-[8.5px] w-[12px]" />
                          <span>{sc.partyBLang.toUpperCase()}</span>
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-serif text-[14px] font-medium text-[var(--stage-ink)]">
                        {sc.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--stage-muted)]">
                        {formatMoney(sc.referenceDocument.declaredDealValue, sc.referenceDocument.currency)} · {sc.origin.split("→")[1]?.trim() || sc.origin}
                      </p>
                    </div>
                  </div>
                );
              })}

              {/* 4th Card: Blank Custom Deal for Real Users */}
              <button
                type="button"
                onClick={() => selectScenario("custom")}
                className={`lot-card group flex cursor-pointer items-center gap-3 rounded-[4px] border border-dashed p-2 text-left ${
                  scenarioId === "custom"
                    ? "border-[var(--gold)] bg-[#2a251f] shadow-[0_2px_0_rgba(234,210,154,0.35)]"
                    : "border-[var(--stage-rule)] bg-[#1d1a17]/80 hover:border-[var(--gold)]/70 hover:bg-[#26221d]"
                }`}
              >
                <div className="flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded-[3px] border border-[var(--stage-rule)] bg-[#161412] text-[var(--gold)]">
                  <Plus className="h-5 w-5" strokeWidth={1.75} />
                  <span className="mt-0.5 font-mono text-[8.5px] uppercase tracking-wider">New</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--gold)]">
                    Your Real Deal
                  </p>
                  <p className="mt-0.5 truncate font-serif text-[14px] font-medium text-[var(--stage-ink)]">
                    Blank Bilateral Table
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--stage-muted)]">
                    10 languages · Upload PDF &amp; Photo
                  </p>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* Inline Alert Rule */}
        {errorBanner && (
          <div
            role="alert"
            className="border-b border-[#e85d44]/40 bg-[#3a1914]"
          >
            <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-2.5 text-xs text-[#ffd7cf] sm:px-8">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="btn-dark-tactile px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#ffd7cf]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* 1C. Full-Width Braun Acoustic Interpreter Console (Dark Charcoal Surface) */}
        <section
          aria-label="Live Voice Interpreter Console"
          className="bg-[#201d1a]/95"
        >
          <div className="mx-auto grid max-w-[1440px] divide-y divide-[var(--stage-rule)] lg:grid-cols-[1fr_208px_1fr] lg:divide-x lg:divide-y-0">
            {/* PARTY A ACOUSTIC DECK */}
            <div className="min-w-0 px-5 py-4 sm:px-7">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    aria-hidden="true"
                    className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-[#ead29a]/45 bg-[#2f281d] font-mono text-[12px] font-semibold tracking-[0.06em] text-[var(--gold)] shadow-[inset_0_1px_0_rgba(234,210,154,0.22)]"
                  >
                    {getPartyInitials(partyAName, "PA")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 whitespace-nowrap font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--gold)]">
                        Side A
                      </span>
                      <span className="text-[var(--stage-rule)]">·</span>
                      <span className="truncate font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--stage-muted)]">
                        Click to edit
                      </span>
                    </div>
                    <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                      <input
                        size={1}
                        aria-label="Party A name"
                        value={partyAName}
                        onChange={(e) => setPartyAName(e.target.value)}
                        onBlur={() => void broadcastRoomState({ partyAName })}
                        placeholder="Party A Name"
                        className="editable-field-dark min-w-0 flex-1 max-w-[260px] px-1 py-0.5 font-serif text-[17px] font-medium leading-tight text-[var(--stage-ink)]"
                      />
                      <Pencil className="h-3 w-3 shrink-0 text-[var(--gold)]/60" strokeWidth={1.75} />
                    </div>
                    <input
                      size={1}
                      aria-label="Party A role and location"
                      value={partyARole}
                      onChange={(e) => setPartyARole(e.target.value)}
                      placeholder="Exporter / Origin"
                      className="editable-field-dark mt-0.5 block w-full max-w-[260px] px-1 py-0.5 font-mono text-[10.5px] text-[var(--stage-muted)]"
                    />
                  </div>
                </div>
                <div className="btn-dark-tactile inline-flex shrink-0 self-start items-center gap-2 px-2.5 py-1.5 sm:self-auto">
                  <LanguageFlag code={partyALang} className="h-[11px] w-4" />
                  <select
                    aria-label="Party A language"
                    value={partyALang}
                    onChange={(e) => setPartyALang(e.target.value)}
                    className="cursor-pointer bg-transparent font-mono text-xs text-[var(--stage-ink)] outline-none"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-[#1f1c19] text-[#f5efe4]">
                        {l.nativeLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3.5 flex items-center gap-3">
                <button
                  type="button"
                  disabled={processingSide !== null || liveSide === "B"}
                  onClick={() => void toggleLiveMic("A")}
                  aria-label={
                    liveSide === "A"
                      ? `Stop speaking and translate to ${langLabel(partyBLang)}`
                      : `Click to speak in ${langLabel(partyALang)}`
                  }
                  className={`inline-flex shrink-0 items-center gap-2 px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] ${
                    liveSide === "A"
                      ? "btn-accent-tactile recording-pulse"
                      : "btn-gold-tactile"
                  }`}
                >
                  {liveSide === "A" ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <span className="h-2 w-2 rounded-full bg-[var(--vermilion)]" />
                      <Mic className="h-3.5 w-3.5" strokeWidth={2.2} />
                      <span>Speak {partyALang.toUpperCase()}</span>
                    </>
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <AcousticRibbon
                    level={levelA}
                    active={liveSide === "A" || levelA > 0.05}
                    accent={liveSide === "A" ? "vermilion" : "gold"}
                    theme="dark"
                    statusLabel={
                      liveSide === "A"
                        ? liveStatus === "connecting"
                          ? "Connecting Mic…"
                          : "Recording Live"
                        : levelA > 0.05
                          ? "Voice Incoming"
                          : "Ready for Voice"
                    }
                  />
                </div>
              </div>

              {liveSide === "A" && (liveInputTranscript || liveOutputTranscript) && (
                <div className="mt-3 border-l-2 border-[var(--gold)] pl-3 text-xs">
                  <p className="text-[var(--stage-ink)]">{liveInputTranscript || "Listening…"}</p>
                  {liveOutputTranscript && (
                    <p className="mt-0.5 font-serif italic text-[var(--gold)]">
                      → {liveOutputTranscript}
                    </p>
                  )}
                </div>
              )}

              <form
                className="mt-3 flex items-center gap-2 rounded-[4px] border border-[var(--stage-rule)] bg-[#151311] p-1.5 pl-3 focus-within:border-[var(--gold)]"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draftA.trim() || processingSide !== null) return;
                  const text = draftA;
                  void submitTurn({ side: "A", text, mode: "typed" }).then((ok) => {
                    if (ok) setDraftA("");
                  });
                }}
              >
                <input
                  value={draftA}
                  onChange={(e) => setDraftA(e.target.value)}
                  disabled={processingSide !== null}
                  placeholder={`Or type in ${langLabel(partyALang)}…`}
                  className="w-full bg-transparent text-xs text-[var(--stage-ink)] placeholder:text-[var(--stage-muted)]/70 outline-none"
                />
                <button
                  type="submit"
                  disabled={processingSide !== null || !draftA.trim()}
                  className="btn-gold-tactile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                >
                  <Send className="h-3 w-3" strokeWidth={2.2} />
                  <span>Send</span>
                </button>
              </form>
            </div>

            {/* CENTER CALIBRATED RISK DIAL */}
            <DriftRiskDial
              audit={audit}
              exposure={exposure}
              protectedAmount={protectedAmount}
              peakRiskPct={peakRiskPct}
              currency={referenceDocument?.currency ?? "USD"}
              partyALang={partyALang}
              partyBLang={partyBLang}
              signalsExpanded={signalsExpanded}
              onOpenHelp={() => {
                setHelpTab("drift");
                setHelpOpen(true);
              }}
              onToggleSignals={() => setSignalsExpanded((v) => !v)}
            />

            {/* PARTY B ACOUSTIC DECK */}
            <div className="min-w-0 px-5 py-4 sm:px-7">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    aria-hidden="true"
                    className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-[#9fb2cc]/35 bg-[#1f242c] font-mono text-[12px] font-semibold tracking-[0.06em] text-[#d7e2f2] shadow-[inset_0_1px_0_rgba(159,178,204,0.2)]"
                  >
                    {getPartyInitials(partyBName, "PB")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 whitespace-nowrap font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#b8cae3]">
                        Side B
                      </span>
                      <span className="text-[var(--stage-rule)]">·</span>
                      <span className="truncate font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--stage-muted)]">
                        Click to edit
                      </span>
                    </div>
                    <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                      <input
                        size={1}
                        aria-label="Party B name"
                        value={partyBName}
                        onChange={(e) => setPartyBName(e.target.value)}
                        onBlur={() => void broadcastRoomState({ partyBName })}
                        placeholder="Party B Name"
                        className="editable-field-dark min-w-0 flex-1 max-w-[260px] px-1 py-0.5 font-serif text-[17px] font-medium leading-tight text-[var(--stage-ink)]"
                      />
                      <Pencil className="h-3 w-3 shrink-0 text-[#b8cae3]/60" strokeWidth={1.75} />
                    </div>
                    <input
                      size={1}
                      aria-label="Party B role and location"
                      value={partyBRole}
                      onChange={(e) => setPartyBRole(e.target.value)}
                      placeholder="Overseas Buyer"
                      className="editable-field-dark mt-0.5 block w-full max-w-[260px] px-1 py-0.5 font-mono text-[10.5px] text-[var(--stage-muted)]"
                    />
                  </div>
                </div>
                <div className="btn-dark-tactile inline-flex shrink-0 self-start items-center gap-2 px-2.5 py-1.5 sm:self-auto">
                  <LanguageFlag code={partyBLang} className="h-[11px] w-4" />
                  <select
                    aria-label="Party B language"
                    value={partyBLang}
                    onChange={(e) => setPartyBLang(e.target.value)}
                    className="cursor-pointer bg-transparent font-mono text-xs text-[var(--stage-ink)] outline-none"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-[#1f1c19] text-[#f5efe4]">
                        {l.nativeLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3.5 flex items-center gap-3">
                <button
                  type="button"
                  disabled={processingSide !== null || liveSide === "A"}
                  onClick={() => void toggleLiveMic("B")}
                  aria-label={
                    liveSide === "B"
                      ? `Stop speaking and translate to ${langLabel(partyALang)}`
                      : `Click to speak in ${langLabel(partyBLang)}`
                  }
                  className={`inline-flex shrink-0 items-center gap-2 px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] ${
                    liveSide === "B"
                      ? "btn-accent-tactile recording-pulse"
                      : "btn-gold-tactile"
                  }`}
                >
                  {liveSide === "B" ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <span className="h-2 w-2 rounded-full bg-[var(--vermilion)]" />
                      <Mic className="h-3.5 w-3.5" strokeWidth={2.2} />
                      <span>Speak {partyBLang.toUpperCase()}</span>
                    </>
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <AcousticRibbon
                    level={levelB}
                    active={liveSide === "B" || levelB > 0.05}
                    accent={liveSide === "B" ? "vermilion" : levelB > 0.05 ? "forest" : "gold"}
                    theme="dark"
                    statusLabel={
                      liveSide === "B"
                        ? liveStatus === "connecting"
                          ? "Connecting Mic…"
                          : "Recording Live"
                        : levelB > 0.05
                          ? "Translated Voice"
                          : "Ready for Voice"
                    }
                  />
                </div>
              </div>

              {liveSide === "B" && (liveInputTranscript || liveOutputTranscript) && (
                <div className="mt-3 border-l-2 border-[var(--gold)] pl-3 text-xs">
                  <p className="text-[var(--stage-ink)]">{liveInputTranscript || "Listening…"}</p>
                  {liveOutputTranscript && (
                    <p className="mt-0.5 font-serif italic text-[var(--gold)]">
                      → {liveOutputTranscript}
                    </p>
                  )}
                </div>
              )}

              <form
                className="mt-3 flex items-center gap-2 rounded-[4px] border border-[var(--stage-rule)] bg-[#151311] p-1.5 pl-3 focus-within:border-[var(--gold)]"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draftB.trim() || processingSide !== null) return;
                  const text = draftB;
                  void submitTurn({ side: "B", text, mode: "typed" }).then((ok) => {
                    if (ok) setDraftB("");
                  });
                }}
              >
                <input
                  value={draftB}
                  onChange={(e) => setDraftB(e.target.value)}
                  disabled={processingSide !== null}
                  placeholder={`Or type in ${langLabel(partyBLang)}…`}
                  className="w-full bg-transparent text-xs text-[var(--stage-ink)] placeholder:text-[var(--stage-muted)]/70 outline-none"
                />
                <button
                  type="submit"
                  disabled={processingSide !== null || !draftB.trim()}
                  className="btn-gold-tactile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                >
                  <Send className="h-3 w-3" strokeWidth={2.2} />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>

          {activeDeviceSide !== "BOTH" && (
            <div className="border-t border-[var(--stage-rule)] bg-[#1c1915] px-5 py-2 text-center font-mono text-[10.5px] tracking-[0.08em] text-[var(--gold)] sm:px-8">
              ● Joined Room <span className="font-semibold">{roomId}</span> as{" "}
              <span className="font-semibold">
                Party {activeDeviceSide} ({activeDeviceSide === "A" ? partyAName : partyBName})
              </span>{" "}
              · {roomSyncConnected ? "Live Two-Device Sync Active" : "Sync Ready"}
            </div>
          )}

          {/* Expandable Calibrated Signal Strip (Dark Stage) */}
          {audit && (
            <div
              className="accord-reveal"
              data-open={signalsExpanded ? "true" : "false"}
            >
              <div>
                <div className="border-t border-[var(--stage-rule)] bg-[#161411]">
                  <div className="mx-auto grid max-w-[1440px] gap-4 px-5 py-3.5 sm:grid-cols-3 lg:grid-cols-6 sm:px-8">
                    {audit.signals.map((sig) => (
                      <div key={sig.key} className="space-y-0.5">
                        <p className="text-[11px] font-medium text-[var(--stage-ink)]">{sig.label}</p>
                        <p className="font-mono text-xs tabular">
                          <span
                            className={
                              sig.triggered
                                ? "font-semibold text-[#f26b52]"
                                : "text-[#66cf9b]"
                            }
                          >
                            P={Math.round(sig.probability * 100)}%
                          </span>
                          <span className="ml-2 text-[10px] text-[var(--stage-muted)]">
                            c={Math.round(sig.confidence * 100)}%
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* =====================================================================
          ZONE 2: WARM ARCHIVAL PAPER NEGOTIATION TABLE (64%) + SPOKEN RECORD (36%)
          Crisp light-paper contrast for reading clauses, redlines & sealing
         ===================================================================== */}
      <main
        className={`mx-auto grid w-full max-w-[1440px] flex-1 lg:grid-cols-[minmax(0,1.75fr)_minmax(320px,1fr)] ${
          memoOpen ? "no-print" : ""
        }`}
      >
        {/* HERO LEFT/CENTER — THE LIVING BILINGUAL ACCORD SHEET */}
        <section className="flex min-w-0 flex-col border-b border-[var(--rule-strong)] bg-[var(--paper-sheet)] px-5 py-6 sm:px-9 lg:border-b-0 lg:border-r">
          {/* Document Masthead with Active Craft Lot Visual Anchor */}
          <div className="flex flex-col gap-3 border-b border-[var(--rule-strong)] pb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
              {/* Craft Lot Photo Thumbnail (or Upload Product Photo in Custom Deal mode) */}
              <input
                ref={productPhotoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setCustomProductImage(String(reader.result || ""));
                  reader.readAsDataURL(file);
                }}
              />
              {activeLotImage ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImage({
                      src: activeLotImage,
                      title,
                      lotCode: activeScenario?.lotCode,
                      origin: activeScenario?.origin,
                      specLine: activeScenario?.specLine,
                      canChangePhoto: scenarioId === "custom",
                    })
                  }
                  title="Click to inspect & zoom craft photo"
                  aria-label={`Inspect and zoom photo of ${title}`}
                  className="group relative h-16 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-[4px] border border-[var(--rule-strong)] bg-[#1a1816] shadow-sm"
                >
                  <img
                    src={activeLotImage}
                    alt={title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
                  />
                  <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-[2px] bg-[#141210]/80 text-[var(--gold)] opacity-85 transition group-hover:bg-[#141210] group-hover:opacity-100">
                    <ZoomIn className="h-3 w-3" strokeWidth={2} />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => productPhotoInputRef.current?.click()}
                  className="btn-tactile flex h-16 w-20 shrink-0 flex-col items-center justify-center gap-1 text-[var(--ink-muted)]"
                  title="Attach a photo of the product or craft lot being negotiated"
                >
                  <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
                  <span className="font-mono text-[8.5px] uppercase tracking-wider">Add Photo</span>
                </button>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                  {activeScenario
                    ? `${activeScenario.lotCode} · ${activeScenario.origin}`
                    : `Living Bilateral Accord · ${langLabel(partyALang)} / ${langLabel(partyBLang)}`}
                </p>
                <div className="mt-0.5 flex min-w-0 items-center gap-2">
                  <input
                    size={1}
                    aria-label="Deal title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={() => void broadcastRoomState({ title })}
                    placeholder="Enter Bilateral Deal Title…"
                    className="editable-field min-w-0 flex-1 px-1 py-0.5 font-serif text-xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-[26px]"
                  />
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} />
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => selectScenario(scenarioId)}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 uppercase tracking-[0.1em]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Reset</span>
              </button>
              <button
                type="button"
                disabled={terms.length === 0}
                onClick={() => setMemoOpen(true)}
                className="btn-primary-tactile inline-flex items-center gap-1.5 px-3.5 py-2 uppercase tracking-[0.1em]"
              >
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>
                  {activeGuards.length > 0
                    ? `Review (${activeGuards.length} ${activeGuards.length === 1 ? "Redline" : "Redlines"})`
                    : "Seal & Export"}
                </span>
              </button>
            </div>
          </div>

          {/* Upgrade 1: Attached Commercial Reference Document Strip (Spoken-vs-Document Ground Truth) */}
          <div className="border-b border-[var(--rule)] py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                {referenceDocument ? (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                    <span className="uppercase tracking-[0.14em] text-[var(--ink)]">
                      Ref Document:
                    </span>
                    <span className="max-w-full truncate font-medium text-[var(--ink)]">
                      {referenceDocument.fileName}
                    </span>
                    <span className="text-[var(--rule-strong)]">·</span>
                    <span className="whitespace-nowrap">
                      {formatMoney(
                        referenceDocument.declaredDealValue,
                        referenceDocument.currency,
                      )}
                    </span>
                    <span className="text-[var(--rule-strong)]">·</span>
                    <span className="whitespace-nowrap">
                      {referenceDocument.clauses.length} clauses
                    </span>
                  </div>
                ) : (
                  <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                    No contract attached yet — upload a quote PDF, photo, or TXT to catch spoken contradictions.
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em]">
                {referenceDocument && (
                  <button
                    type="button"
                    onClick={() => setDocExpanded((v) => !v)}
                    aria-expanded={docExpanded}
                    className="btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5"
                  >
                    <FileText className="h-3.5 w-3.5 text-[var(--ink-muted)]" strokeWidth={1.75} />
                    <span>{docExpanded ? "Hide Clauses" : "Inspect Clauses"}</span>
                    {docExpanded ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                )}
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,application/pdf,image/*,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadDocument(file);
                  }}
                />
                <button
                  type="button"
                  disabled={ingestingDoc}
                  onClick={() => docInputRef.current?.click()}
                  className="btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--ink)]" strokeWidth={1.75} />
                  <span>{ingestingDoc ? "Indexing…" : "Upload PDF / Photo"}</span>
                </button>
              </div>
            </div>

            {referenceDocument && (
              <div
                className="accord-reveal"
                data-open={docExpanded ? "true" : "false"}
              >
                <div>
                  <div className="mt-3 border border-[var(--rule)] bg-[var(--paper)] px-4 py-3">
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink)]">
                        {referenceDocument.documentType}:{" "}
                      </span>
                      {referenceDocument.summary}
                    </p>
                    <div className="mt-2.5 divide-y divide-[var(--rule)] border-t border-[var(--rule)]">
                      {referenceDocument.clauses.map((clause, idx) => (
                        <div
                          key={`${clause.section}-${idx}`}
                          className="grid gap-2 py-2 text-xs sm:grid-cols-[120px_1fr]"
                        >
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-faint)]">
                            {clause.section} · {clause.topic}
                          </span>
                          <div>
                            <p className="font-serif text-[13px] text-[var(--ink)]">
                              “{clause.verbatim}”
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                              {clause.implication}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 1-Click Sample Demo Strip — Hidden automatically once user enters custom typed/voice turns */}
          {activeScenario &&
            nextRehearsalTurn &&
            utterances.every((u) => u.mode === "rehearsal" || u.mode === "counter-offer") && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[4px] border border-[var(--rule-strong)] bg-[var(--paper)] px-5 py-4 shadow-[0_1px_0_rgba(21,20,18,0.08)]">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vermilion)]">
                    1-Click Sample Demo · Turn {rehearsalStep + 1} of {activeScenario.turns.length} ·{" "}
                    <span className="text-[var(--ink)]">
                      {nextRehearsalTurn.speakerName} ({nextRehearsalTurn.side === "A" ? partyALang.toUpperCase() : partyBLang.toUpperCase()})
                    </span>
                  </p>
                  <p className="mt-1 font-serif text-[15px] italic text-[var(--ink)]">
                    “{nextRehearsalTurn.text}”
                  </p>
                </div>
                <button
                  type="button"
                  disabled={processingSide !== null || liveSide !== null}
                  onClick={() => void playNextRehearsalTurn()}
                  className="btn-accent-tactile inline-flex shrink-0 items-center gap-2 px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>
                    {processingSide
                      ? `Interpreting… ${processingElapsed.toFixed(1)}s`
                      : `Play Sample Turn ${rehearsalStep + 1}`}
                  </span>
                </button>
              </div>
            )}

          {/* Live Processing Line */}
          {processingSide && (
            <div className="mt-4 border-b border-[var(--rule)] py-3 font-mono text-xs text-[var(--ink-muted)]">
              ● Interpreting Side {processingSide}, cross-checking attached contract, and calibrating drift probabilities… ({processingElapsed.toFixed(1)}s)
            </div>
          )}
          {!processingSide && enrichingTurn && (
            <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-[var(--ink-faint)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--vermilion)]" />
              <span>Grounding landed-cost exposure &amp; voicing translation in background…</span>
            </div>
          )}

          {/* Column Headers for the Treaty */}
          {terms.length > 0 && (
            <div className="mt-6 grid grid-cols-2 border-b border-[var(--rule-strong)] pb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-faint)]">
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                <LanguageFlag code={partyALang} className="h-[10px] w-[14px]" />
                <span className="truncate">{langLabel(partyALang)} · {partyAName}</span>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate sm:pl-6">
                <LanguageFlag code={partyBLang} className="h-[10px] w-[14px]" />
                <span className="truncate">{langLabel(partyBLang)} · {partyBName}</span>
              </span>
            </div>
          )}

          {/* Clauses + Inline Vermilion Redlines */}
          <div className="flex-1">
            {terms.length === 0 && !processingSide ? (
              <div className="py-10">
                <p className="max-w-xl font-serif text-[23px] font-normal leading-snug text-[var(--ink)]">
                  Speak in your own language. Every commitment is cross-checked
                  against the attached commercial document, priced for hidden
                  exposure, and redlined before either side agrees.
                </p>

                {/* First-Time Visitor 3-Step Interactive Guide */}
                <div className="mt-6 grid gap-4 border-y border-[var(--rule)] py-4 sm:grid-cols-3">
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--vermilion)]">
                      {activeScenario ? "Step 1 · Speak or Try Demo" : "Step 1 · Speak or Type Live"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                      {activeScenario ? (
                        <>
                          Click <strong className="text-[var(--ink)]">Speak {partyALang.toUpperCase()}</strong> /{" "}
                          <strong className="text-[var(--ink)]">Speak {partyBLang.toUpperCase()}</strong> above, type below it, or press{" "}
                          <strong className="text-[var(--ink)]">Play Sample Turn 1</strong>.
                        </>
                      ) : (
                        <>
                          Click <strong className="text-[var(--ink)]">Speak {partyALang.toUpperCase()}</strong> /{" "}
                          <strong className="text-[var(--ink)]">Speak {partyBLang.toUpperCase()}</strong> above, or type a message on either side to start compiling terms.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-[var(--rule)] sm:pl-4">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
                      Step 2 · Attach Your Contract
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                      {activeScenario ? (
                        <>
                          Click <strong className="text-[var(--ink)]">Upload PDF / Photo</strong> to index your own quote or select{" "}
                          <strong className="text-[var(--ink)]">Blank Bilateral Table</strong> above.
                        </>
                      ) : (
                        <>
                          Click <strong className="text-[var(--ink)]">Upload PDF / Photo</strong> to index your quote or{" "}
                          <strong className="text-[var(--ink)]">Add Photo</strong> to attach your product image.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-[var(--rule)] sm:pl-4">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--forest)]">
                      Step 3 · Counter &amp; Seal
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                      Resolve redlines with voiced diplomatic counter-offers, then click{" "}
                      <strong className="text-[var(--ink)]">Seal &amp; Export</strong> for a SHA-256 addendum.
                    </p>
                  </div>
                </div>

                {activeScenario && (
                  <p className="mt-4 max-w-2xl text-xs leading-relaxed text-[var(--ink-muted)]">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink)]">
                      Sample Context:{" "}
                    </span>
                    {activeScenario.context}
                  </p>
                )}
              </div>
            ) : (
              <div>
                {/* Active Redlines First */}
                {activeGuards.map((term, idx) => {
                  const draftingForTerm =
                    draftingCounterKey?.startsWith(`${term.id}:`)
                      ? (draftingCounterKey.slice(term.id.length + 1) as CounterOfferStance)
                      : null;
                  return (
                    <DisputeGuardCard
                      key={term.id}
                      term={term}
                      clauseIndex={idx}
                      partyALangCode={partyALang}
                      partyBLangCode={partyBLang}
                      partyALangLabel={langLabel(partyALang)}
                      partyBLangLabel={langLabel(partyBLang)}
                      highlighted={highlightedClauseId === term.id}
                      exposure={idx === 0 ? exposure : null}
                      resolvingOptionId={resolvingKey}
                      counterDraft={counterDrafts[term.id] ?? null}
                      draftingStance={draftingForTerm}
                      onResolve={(tId, optId) => void handleResolveGuard(tId, optId)}
                      onDraftCounterOffer={(t, stance) => void handleDraftCounterOffer(t, stance)}
                      onPlayCounterAudio={handlePlayCounterAudio}
                      onCommitCounterOffer={(t, draft) => void handleCommitCounterOffer(t, draft)}
                    />
                  );
                })}

                {/* Clean Hairline Bilingual Clause Rows */}
                {terms
                  .filter((t) => !activeGuards.some((g) => g.id === t.id))
                  .map((term, idx) => {
                    const num = String(activeGuards.length + idx + 1).padStart(2, "0");
                    const isLocked = term.status === "locked";
                    const isHighlighted = highlightedClauseId === term.id;
                    return (
                      <article
                        key={term.id}
                        id={`clause-${term.id}`}
                        className={`clause-enter scroll-mt-6 grid gap-5 border-b border-[var(--rule)] py-5 sm:grid-cols-2 ${
                          isLocked ? "bg-[var(--paper-verified)]/55 px-3 -mx-3" : ""
                        } ${isHighlighted ? "clause-flash" : ""}`}
                      >
                        <div className="pr-2">
                          <div className="flex items-baseline gap-2.5">
                            <span className="font-mono text-[11px] text-[var(--ink-faint)] tabular">
                              §{num}
                            </span>
                            <h3 className="font-serif text-[17px] font-medium text-[var(--ink)]">
                              {term.titleA}
                            </h3>
                          </div>
                          <p className="mt-1.5 pl-7 text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                            {term.valueA}
                          </p>
                        </div>

                        <div className="border-t border-[var(--rule)] pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-serif text-[17px] font-medium text-[var(--ink)]">
                              {term.titleB}
                            </h3>
                            <span
                              className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
                                isLocked
                                  ? "font-semibold text-[var(--forest)]"
                                  : "text-[var(--ink-faint)]"
                              }`}
                            >
                              {isLocked ? "Locked ✓" : term.category}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                            {term.valueB}
                          </p>
                        </div>
                      </article>
                    );
                  })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT MARGIN — REDESIGNED SPOKEN RECORD PANEL */}
        <SpokenRecordPanel
          utterances={utterances}
          terms={terms}
          partyAName={partyAName}
          partyBName={partyBName}
          partyALang={partyALang}
          partyBLang={partyBLang}
          liveSide={liveSide}
          liveStatus={liveStatus}
          liveInputTranscript={liveInputTranscript}
          liveOutputTranscript={liveOutputTranscript}
          processingSide={processingSide}
          processingElapsed={processingElapsed}
          playingUtteranceId={playingUtteranceId}
          onReplayUtterance={(u) => void handleReplayUtterance(u)}
          onInspectClause={handleInspectClause}
        />
      </main>

      {/* Modals */}
      <AccordMemoModal
        open={memoOpen}
        title={title}
        lotCode={activeScenario?.lotCode}
        origin={activeScenario?.origin}
        partyAName={partyAName}
        partyBName={partyBName}
        partyALangLabel={langLabel(partyALang)}
        partyBLangLabel={langLabel(partyBLang)}
        referenceDocument={referenceDocument}
        terms={terms}
        audit={audit}
        exposure={exposure}
        peakRisk={peakRisk}
        protectedAmount={protectedAmount}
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
        onNewRoom={handleRotateRoomId}
        onClose={() => setInviteOpen(false)}
      />

      <HowItWorksModal
        open={helpOpen}
        initialTab={helpTab}
        onClose={() => setHelpOpen(false)}
      />

      <CraftLightboxModal
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
        onChangePhoto={() => productPhotoInputRef.current?.click()}
      />

      {/* API Key Modal */}
      {keyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151412]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Gemini API Key Settings"
        >
          <div className="w-full max-w-md border border-[var(--rule-strong)] bg-[var(--paper-sheet)] p-7 text-[var(--ink)] shadow-[0_28px_80px_rgba(21,20,18,0.24)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--rule)] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-faint)]">
                  Runtime Credentials
                </p>
                <h2 className="mt-1 font-serif text-2xl font-normal">
                  Gemini API Key
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setKeyModalOpen(false)}
                className="font-mono text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Close
              </button>
            </div>

            <p className="mt-4 text-[13px] leading-relaxed text-[var(--ink-muted)]">
              {serverKeyConfigured
                ? "A server key is already active on this deployment. You may optionally override it for your current browser session."
                : "Enter a Google AI Studio key (Free Tier supports live voice translation, bilingual compilation, and calibrated auditing). Stored in sessionStorage only."}
            </p>

            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="AQ.... or AIza..."
              className="mt-4 w-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--ink)]"
            />

            <div className="mt-5 flex items-center justify-end gap-4">
              {customApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.removeItem("accordlive_gemini_key");
                    setCustomApiKey("");
                    setKeyDraft("");
                  }}
                  className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)] hover:text-[var(--ink)]"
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
                className="bg-[var(--ink)] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--paper-sheet)] hover:bg-[#2c2a26]"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Audit Trace Sheet */}
      {traceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live Audit Trace"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTraceOpen(false);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-[#151412]/40 backdrop-blur-[1px]"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--rule-strong)] bg-[var(--paper-sheet)] p-6 text-[var(--ink)] shadow-2xl">
            <div className="flex items-baseline justify-between border-b border-[var(--rule-strong)] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-faint)]">
                  Runtime Telemetry
                </p>
                <h2 className="mt-1 font-serif text-2xl font-normal">
                  Live Audit Trace
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTraceOpen(false)}
                className="font-mono text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex-1 divide-y divide-[var(--rule)] overflow-y-auto">
              {telemetry.length === 0 ? (
                <p className="py-6 font-serif text-sm italic text-[var(--ink-faint)]">
                  No runtime calls recorded yet. Play a turn or speak live to
                  inspect models, latencies, and calibrated probabilities.
                </p>
              ) : (
                telemetry.map((entry) => (
                  <div key={entry.id} className="py-3.5 text-xs">
                    <div className="flex items-baseline justify-between font-mono text-[11px]">
                      <span className="font-semibold text-[var(--ink)]">{entry.model}</span>
                      <span className="text-[var(--ink-faint)] tabular">{entry.latencyMs} ms</span>
                    </div>
                    <p className="mt-1 text-[var(--ink-muted)]">{entry.detail}</p>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--rule)] pt-3.5 font-mono text-[10px] uppercase tracking-[0.12em]">
              <span
                className={
                  serverKeyConfigured || customApiKey
                    ? "text-[var(--forest)]"
                    : "text-[var(--vermilion)]"
                }
              >
                {customApiKey
                  ? "Custom Session Key Active"
                  : serverKeyConfigured
                    ? "Server Runtime Active"
                    : "No API Key Configured"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTraceOpen(false);
                  setKeyModalOpen(true);
                }}
                className="text-[var(--ink)] underline decoration-[var(--rule-strong)] underline-offset-4 hover:decoration-[var(--ink)]"
              >
                {customApiKey ? "Manage Key" : "Use Own Key"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Cloud Archive Sheet */}
      {archiveOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Verified Accord Archive"
          onClick={(e) => {
            if (e.target === e.currentTarget) setArchiveOpen(false);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-[#151412]/40 backdrop-blur-[1px]"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--rule-strong)] bg-[var(--paper-sheet)] p-6 text-[var(--ink)] shadow-2xl">
            <div className="flex items-baseline justify-between border-b border-[var(--rule-strong)] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--forest)]">
                  Verified Deal Ledger
                </p>
                <h2 className="mt-1 font-serif text-2xl font-normal">
                  Saved Accords
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                className="font-mono text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Close
              </button>
            </div>

            <div className="mt-5 flex-1 overflow-y-auto">
              {!user ? (
                <div className="border-y border-[var(--rule)] py-6">
                  <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
                    Sign in with Google to archive verified bilingual accords
                    and keep a permanent record of resolved ambiguities.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSignInOnly()}
                    className="mt-4 bg-[var(--ink)] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.12em] text-[var(--paper-sheet)] hover:bg-[#2c2a26]"
                  >
                    Sign in with Google
                  </button>
                  {authFallbackUrl && (
                    <p className="mt-3 text-xs">
                      <a
                        href={authFallbackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-4"
                      >
                        Open in Browser to Sign In ↗
                      </a>
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3 font-mono text-[11px]">
                    <span className="truncate text-[var(--ink-muted)]">{user.email}</span>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="uppercase tracking-wider text-[var(--ink)] underline underline-offset-4"
                    >
                      Sign out
                    </button>
                  </div>

                  {archivedAccords.length === 0 ? (
                    <p className="py-6 font-serif text-sm italic text-[var(--ink-faint)]">
                      No archived accords yet. Export any negotiation from the
                      Verified Accord view to save it here.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--rule)]">
                      {archivedAccords.map((item) => (
                        <article key={item.id} className="py-4 text-xs">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-serif text-base font-medium text-[var(--ink)]">
                              {item.title}
                            </h3>
                            <span className="font-mono text-[11px] text-[var(--forest)] tabular">
                              {Math.round(item.riskBefore * 100)}% →{" "}
                              {Math.round(item.riskAfter * 100)}%
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-faint)]">
                            {item.partyALang} ⇄ {item.partyBLang} · {item.termsCount} clauses ·{" "}
                            {item.ambiguitiesCaught} redlines
                          </p>
                          <p className="mt-1.5 line-clamp-2 text-[var(--ink-muted)]">
                            {item.summaryB}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}

              {archiveError && (
                <div
                  role="alert"
                  className="mt-4 border-l-2 border-[var(--vermilion)] bg-[var(--paper-redline)] p-3 text-xs text-[var(--vermilion)]"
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
