export type PartySide = "A" | "B";

export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  locale: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "id", label: "Indonesian", nativeLabel: "Bahasa Indonesia", locale: "id-ID" },
  { code: "en", label: "English", nativeLabel: "English", locale: "en-US" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語", locale: "ja-JP" },
  { code: "es", label: "Spanish", nativeLabel: "Español", locale: "es-ES" },
  { code: "fr", label: "French", nativeLabel: "Français", locale: "fr-FR" },
  { code: "zh", label: "Mandarin", nativeLabel: "中文", locale: "zh-CN" },
  { code: "ko", label: "Korean", nativeLabel: "한국어", locale: "ko-KR" },
  { code: "de", label: "German", nativeLabel: "Deutsch", locale: "de-DE" },
  { code: "vi", label: "Vietnamese", nativeLabel: "Tiếng Việt", locale: "vi-VN" },
  { code: "th", label: "Thai", nativeLabel: "ไทย", locale: "th-TH" },
];

export type TermCategory =
  | "price"
  | "quantity"
  | "timeline"
  | "delivery"
  | "payment"
  | "warranty"
  | "scope";

export type TermStatus = "proposed" | "disputed" | "locked";

export interface ClarificationOption {
  id: string;
  labelA: string;
  labelB: string;
  bindingDetailA: string;
  bindingDetailB: string;
}

export interface DisputeGuardAlert {
  id: string;
  headlineA: string;
  headlineB: string;
  whyA: string;
  whyB: string;
  riskProbability: number;
  confidence: number;
  category: string;
  options: ClarificationOption[];
  resolvedOptionId?: string;
  resolvedAt?: string;
}

export interface BilingualTerm {
  id: string;
  category: TermCategory;
  titleA: string;
  titleB: string;
  valueA: string;
  valueB: string;
  status: TermStatus;
  sourceUtteranceId: string;
  originalQuote: string;
  translatedQuote: string;
  guard?: DisputeGuardAlert;
}

export interface Utterance {
  id: string;
  side: PartySide;
  sourceLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  timestamp: string;
  mode: "live-voice" | "rehearsal" | "typed";
  audioBase64?: string;
  audioMimeType?: string;
}

export interface CalibratedSignal {
  key: string;
  label: string;
  probability: number;
  confidence: number;
  triggered: boolean;
}

export interface CalibratedAudit {
  overallRisk: number;
  readinessScore: number;
  readinessLabel: string;
  readinessConfidence: number;
  primaryHazard: string;
  signals: CalibratedSignal[];
  inputTokens: number;
  outputTokens: number;
  model: string;
  latencyMs: number;
}

export interface TelemetryEntry {
  id: string;
  timestamp: string;
  stage: "live-translate" | "accord-compiler" | "decision-guard" | "voice-synthesis";
  model: string;
  latencyMs: number;
  detail: string;
}

export interface ScenarioTurn {
  side: PartySide;
  speakerName: string;
  text: string;
  note: string;
}

export interface NegotiationScenario {
  id: string;
  title: string;
  subtitle: string;
  partyAName: string;
  partyARole: string;
  partyALang: string;
  partyBName: string;
  partyBRole: string;
  partyBLang: string;
  context: string;
  turns: ScenarioTurn[];
}

export interface RoomSnapshot {
  roomId: string;
  title: string;
  partyALang: string;
  partyBLang: string;
  partyAName: string;
  partyBName: string;
  scenarioId: string;
  utterances: Utterance[];
  terms: BilingualTerm[];
  audit: CalibratedAudit | null;
  peakRisk: number;
  locked: boolean;
  lockedAt?: string;
  updatedAt: string;
}

export interface ArchivedAccord {
  id: string;
  ownerId: string;
  title: string;
  partyALang: string;
  partyBLang: string;
  scenarioId?: string;
  summaryA: string;
  summaryB: string;
  termsCount: number;
  ambiguitiesCaught: number;
  riskBefore: number;
  riskAfter: number;
  termsJson: string;
  createdAt: string;
}
