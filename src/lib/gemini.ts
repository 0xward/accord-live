import { GoogleGenAI, Modality } from "@google/genai";
import type {
  BilingualTerm,
  CalibratedAudit,
  CalibratedSignal,
  PartySide,
  Utterance,
} from "./types";
import { SUPPORTED_LANGUAGES } from "./types";

export const COMPILER_MODEL = process.env.GEMINI_COMPILER_MODEL || "gemini-helium";
export const DECISION_MODEL = process.env.GEMINI_DECISION_MODEL || "gemini-decision-2";
export const TRANSLATE_MODEL =
  process.env.GEMINI_TRANSLATE_MODEL || "gemini-4-live-translate";
export const TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";

export function resolveApiKey(requestHeaderKey?: string | null): string | null {
  const header = requestHeaderKey?.trim();
  if (header && header.length >= 16) return header;
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey.length >= 16) return envKey;
  return null;
}

export function getLanguageLabel(code: string): string {
  return SUPPORTED_LANGUAGES.find((lang) => lang.code === code)?.label ?? code;
}

export async function mintLiveTranslateToken(params: {
  apiKey: string;
  sourceLang: string;
  targetLang: string;
  glossaryContext?: string;
}): Promise<{ token: string; model: string; expiresInSeconds: number }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });

  const targetLabel = getLanguageLabel(params.targetLang);
  const sourceLabel = getLanguageLabel(params.sourceLang);

  const systemInstruction = [
    `You are a live commercial negotiation interpreter translating spoken ${sourceLabel} into natural, accurate ${targetLabel}.`,
    "Preserve exact numbers, currencies, dates, Incoterms (FOB, CIF, DDP), deposit percentages, and binding qualifiers without softening or embellishing obligations.",
    params.glossaryContext ? `Deal context: ${params.glossaryContext}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const expireTime = new Date(Date.now() + 20 * 60 * 1000).toISOString();

  const authToken = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime,
      liveConnectConstraints: {
        model: TRANSLATE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: params.targetLang,
            echoTargetLanguage: false,
          },
          systemInstruction,
        } as Record<string, unknown>,
      },
    },
  });

  if (!authToken?.name) {
    throw new Error("Gemini API returned an empty ephemeral auth token.");
  }

  return {
    token: authToken.name,
    model: TRANSLATE_MODEL,
    expiresInSeconds: 1200,
  };
}

export interface CompiledTurnResult {
  translatedText: string;
  terms: BilingualTerm[];
  latencyMs: number;
  model: string;
}

const COMPILER_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    translatedText: {
      type: "string",
      description:
        "Faithful, natural translation of the latest utterance into the target language, preserving exact numbers, currencies, and obligations.",
    },
    terms: {
      type: "array",
      description:
        "Complete updated list of structured bilingual deal terms extracted from the entire conversation so far.",
      items: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Stable slug identifier (e.g. price-unit, delivery-timeline, shipping-incoterm, deposit-policy, ip-ownership).",
          },
          category: {
            type: "string",
            enum: ["price", "quantity", "timeline", "delivery", "payment", "warranty", "scope"],
          },
          titleA: { type: "string", description: "Short term label in Party A's language." },
          titleB: { type: "string", description: "Short term label in Party B's language." },
          valueA: { type: "string", description: "Concise current value/obligation in Party A's language." },
          valueB: { type: "string", description: "Concise current value/obligation in Party B's language." },
          status: {
            type: "string",
            enum: ["proposed", "disputed", "locked"],
          },
          originalQuote: { type: "string" },
          translatedQuote: { type: "string" },
          hasAmbiguity: {
            type: "boolean",
            description:
              "True if this term currently contains an unresolved translation drift, unspoken cost, conflicting expectation, or vague obligation between Party A and Party B.",
          },
          guardHeadlineA: { type: "string" },
          guardHeadlineB: { type: "string" },
          guardWhyA: { type: "string" },
          guardWhyB: { type: "string" },
          options: {
            type: "array",
            description:
              "If hasAmbiguity is true, provide exactly 2 concrete, mutually exclusive bilingual clarifications the parties can choose from to eliminate the trap.",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                labelA: { type: "string" },
                labelB: { type: "string" },
                bindingDetailA: { type: "string" },
                bindingDetailB: { type: "string" },
              },
              required: ["id", "labelA", "labelB", "bindingDetailA", "bindingDetailB"],
            },
          },
        },
        required: [
          "id",
          "category",
          "titleA",
          "titleB",
          "valueA",
          "valueB",
          "status",
          "originalQuote",
          "translatedQuote",
          "hasAmbiguity",
        ],
      },
    },
  },
  required: ["translatedText", "terms"],
};

interface RawCompiledTerm {
  id: string;
  category: BilingualTerm["category"];
  titleA: string;
  titleB: string;
  valueA: string;
  valueB: string;
  status: BilingualTerm["status"];
  originalQuote: string;
  translatedQuote: string;
  hasAmbiguity: boolean;
  guardHeadlineA?: string;
  guardHeadlineB?: string;
  guardWhyA?: string;
  guardWhyB?: string;
  options?: Array<{
    id: string;
    labelA: string;
    labelB: string;
    bindingDetailA: string;
    bindingDetailB: string;
  }>;
}

export async function extractAndTranslateTurn(params: {
  apiKey: string;
  partyALang: string;
  partyBLang: string;
  partyAName: string;
  partyBName: string;
  side: PartySide;
  utteranceText: string;
  existingTranslatedText?: string;
  utteranceId: string;
  priorUtterances: Utterance[];
  existingTerms: BilingualTerm[];
}): Promise<CompiledTurnResult> {
  const started = Date.now();
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  const langA = getLanguageLabel(params.partyALang);
  const langB = getLanguageLabel(params.partyBLang);
  const speakerLang = params.side === "A" ? langA : langB;
  const targetLang = params.side === "A" ? langB : langA;
  const speakerName = params.side === "A" ? params.partyAName : params.partyBName;

  const historyText = params.priorUtterances
    .map(
      (u, idx) =>
        `Turn ${idx + 1} (Party ${u.side}, ${getLanguageLabel(u.sourceLang)}): "${u.originalText}" -> (${getLanguageLabel(u.targetLang)}): "${u.translatedText}"`,
    )
    .join("\n");

  const lockedTermsNote = params.existingTerms
    .filter((t) => t.status === "locked")
    .map((t) => `- [${t.id}] LOCKED: ${t.titleB} = "${t.valueB}" / "${t.valueA}"`)
    .join("\n");

  const prompt = [
    "You are the bilingual Accord Compiler inside AccordLive, a cross-language commercial negotiation room.",
    `Party A (${params.partyAName}) speaks ${langA} (${params.partyALang}).`,
    `Party B (${params.partyBName}) speaks ${langB} (${params.partyBLang}).`,
    "",
    historyText ? `Prior conversation:\n${historyText}\n` : "This is the first utterance of the negotiation.\n",
    lockedTermsNote
      ? `Already LOCKED terms (preserve status="locked" and their values unless explicitly renegotiated):\n${lockedTermsNote}\n`
      : "",
    `Latest utterance from Party ${params.side} (${speakerName}, speaking ${speakerLang}):`,
    `"${params.utteranceText}"`,
    params.existingTranslatedText
      ? `Real-time interpreter translation already produced (${targetLang}): "${params.existingTranslatedText}"`
      : `Translate this utterance faithfully into ${targetLang}.`,
    "",
    "Instructions:",
    `1. Return translatedText in ${targetLang} (if a live interpreter translation was provided, refine only if needed to preserve exact commercial precision).`,
    `2. Maintain a clean, deduplicated list of 2 to 7 structured deal terms in BOTH ${langA} (titleA/valueA) and ${langB} (titleB/valueB).`,
    "3. Actively detect real cross-language commercial traps: e.g., dispatch/ready-to-ship vs door-to-door delivery, FOB vs DDP customs duties, currency conversion drift, non-refundable deposits, vague revision caps, IP ownership timing, utility inclusions, or early termination.",
    "4. When a term has an unresolved ambiguity or mismatch between what Party A meant and what Party B expects, set status='disputed', hasAmbiguity=true, write concise bilingual guardHeadline/guardWhy, and provide exactly 2 concrete, mutually exclusive bilingual clarification options.",
    "5. If a later utterance explicitly resolves a prior ambiguity without remaining conflict, update the term's value and set status='proposed' and hasAmbiguity=false.",
  ].join("\n");

  const interaction = await ai.interactions.create({
    model: COMPILER_MODEL,
    input: prompt,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: COMPILER_RESPONSE_SCHEMA,
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini compiler returned an empty structured response.");
  }

  const parsed = JSON.parse(rawText) as {
    translatedText?: string;
    terms?: RawCompiledTerm[];
  };

  const existingById = new Map(params.existingTerms.map((term) => [term.id, term]));

  const compiledTerms: BilingualTerm[] = (parsed.terms ?? []).map((item) => {
    const prev = existingById.get(item.id);
    if (prev?.status === "locked" && !item.hasAmbiguity) {
      return prev;
    }

    const term: BilingualTerm = {
      id: item.id,
      category: item.category,
      titleA: item.titleA,
      titleB: item.titleB,
      valueA: item.valueA,
      valueB: item.valueB,
      status: item.hasAmbiguity ? "disputed" : item.status,
      sourceUtteranceId: params.utteranceId,
      originalQuote: item.originalQuote,
      translatedQuote: item.translatedQuote,
    };

    if (item.hasAmbiguity && Array.isArray(item.options) && item.options.length >= 2) {
      term.guard = {
        id: `guard-${item.id}`,
        headlineA: item.guardHeadlineA || item.titleA,
        headlineB: item.guardHeadlineB || item.titleB,
        whyA: item.guardWhyA || "Potential cross-language ambiguity detected.",
        whyB: item.guardWhyB || "Potential cross-language ambiguity detected.",
        riskProbability: 0.75,
        confidence: 0.85,
        category: item.category,
        options: item.options.slice(0, 2),
      };
    }

    return term;
  });

  return {
    translatedText: parsed.translatedText || params.existingTranslatedText || params.utteranceText,
    terms: compiledTerms,
    latencyMs: Date.now() - started,
    model: COMPILER_MODEL,
  };
}

const DECISION_SIGNALS_META: Record<
  string,
  { label: string; instructions: string; trueDescription: string; falseDescription: string }
> = {
  semantic_drift: {
    label: "Translation / Obligation Drift",
    instructions:
      "Is there a meaningful gap between what one party actually committed to and what the other party reasonably assumes from the translation?",
    trueDescription:
      "Phrases like ready-to-ship vs delivered, flexible vs unlimited, or all-inclusive vs excluded create conflicting expectations.",
    falseDescription:
      "Both parties share the exact same concrete understanding of the obligation with no hidden semantic gap.",
  },
  delivery_incoterm_risk: {
    label: "Delivery & Liability Ambiguity",
    instructions:
      "Is responsibility for shipping, customs duties, handoff location, or delivery timing still ambiguous or disputed?",
    trueDescription:
      "Missing Incoterms, unclear who pays freight/customs, or confusion between dispatch date and arrival date.",
    falseDescription:
      "Delivery handoff, shipping/customs payer, and timing are explicitly agreed or not applicable to this deal.",
  },
  payment_refund_risk: {
    label: "Payment, Currency & Refund Trap",
    instructions:
      "Are deposit refundability, payment triggers, currency exchange risk, or cancellation penalties underspecified or contested?",
    trueDescription:
      "Deposit terms, currency conversion, payment schedule, or refund rules are left vague or conflicting.",
    falseDescription:
      "Currency, payment milestones, and deposit/cancellation rules are explicitly confirmed by both parties.",
  },
  timeline_mismatch: {
    label: "Deadline & Schedule Mismatch",
    instructions:
      "Could Party A and Party B reasonably expect different dates, milestones, or turnaround times?",
    trueDescription:
      "Deadlines depend on unstated triggers, ambiguous timeframes, or conflicting expectations.",
    falseDescription:
      "Dates, milestones, and trigger events are unambiguous and aligned.",
  },
  hidden_cost_scope_trap: {
    label: "Unspoken Cost / Scope / IP Trap",
    instructions:
      "Are critical scope limits, intellectual property transfer conditions, utilities, taxes, or revision caps left unspoken or disputed?",
    trueDescription:
      "Material extras (taxes, utilities, extra rounds, source file IP ownership) are unstated or mismatched.",
    falseDescription:
      "All material scope boundaries, extra costs, and ownership rights are explicitly settled.",
  },
};

export async function auditNegotiationDecisions(params: {
  apiKey: string;
  partyALang: string;
  partyBLang: string;
  utterances: Utterance[];
  terms: BilingualTerm[];
}): Promise<CalibratedAudit> {
  const started = Date.now();
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });

  const transcriptBlock = params.utterances
    .map(
      (u, idx) =>
        `Turn ${idx + 1} [Party ${u.side} ${u.sourceLang}->${u.targetLang}]: Original="${u.originalText}" | Translated="${u.translatedText}"`,
    )
    .join("\n");

  const termsBlock = params.terms
    .map((t) => {
      const guardState = t.guard?.resolvedOptionId
        ? `RESOLVED(${t.guard.resolvedOptionId})`
        : t.status === "disputed"
          ? "UNRESOLVED_DISPUTE"
          : t.status.toUpperCase();
      return `- [${t.category}] ${t.titleB}: "${t.valueB}" / (${params.partyALang}: "${t.valueA}") | status=${guardState}`;
    })
    .join("\n");

  const sharedInput = [
    "Cross-language commercial negotiation state to audit for hidden misunderstanding risk:",
    "",
    "Spoken turns:",
    transcriptBlock || "(No spoken turns yet)",
    "",
    "Current bilingual accord terms (terms marked LOCKED or RESOLVED have been explicitly confirmed in both languages by both parties):",
    termsBlock || "(No terms extracted yet)",
  ].join("\n");

  const questions: Record<string, Record<string, unknown>> = {};
  for (const [key, meta] of Object.entries(DECISION_SIGNALS_META)) {
    questions[key] = {
      type: "noul",
      instructions: meta.instructions,
      criteria: {
        true_description: meta.trueDescription,
        false_description: meta.falseDescription,
      },
    };
  }

  questions.primary_hazard = {
    type: "choice",
    instructions: "Which commercial dispute risk is the single most urgent to clarify right now?",
    criteria: {
      none_clear: "All material terms are explicitly locked and unambiguous; no urgent dispute risk remains.",
      delivery_logistics: "Shipping, customs duties, Incoterms, or dispatch-vs-arrival confusion.",
      payment_deposit: "Currency, deposit refundability, payment timing, or cancellation terms.",
      scope_ip_extras: "Scope boundaries, revision limits, IP transfer timing, or unspoken utility/extra costs.",
      timeline_expectation: "Conflicting expectations around deadlines or delivery dates.",
    },
  };

  questions.deal_readiness = {
    type: "score",
    instructions: "How safe is it for both parties to sign and lock this cross-language accord right now without future dispute?",
    criteria: [
      "Critical dispute risk: major unspoken contradiction or translation drift will almost certainly cause a costly dispute.",
      "High ambiguity: at least one core obligation (delivery, payment, or scope) is interpreted differently by each side.",
      "Moderate risk: basic numbers align, but key conditions (refunds, duties, or limits) still need explicit confirmation.",
      "Mostly clear: main obligations align with only minor clarifications helpful.",
      "Verified safe: all material obligations, responsibilities, and edge cases are explicitly aligned in both languages.",
    ],
  };

  const result = await ai.decisions.create({
    model: DECISION_MODEL,
    input: sharedInput,
    questions: questions as never,
  });

  const answers = (result.answers ?? {}) as Record<
    string,
    {
      type?: string;
      noul?: number;
      choice?: string;
      score?: number;
      confidence?: number;
      probabilities?: Record<string, number>;
      legend?: Record<string, string>;
    }
  >;

  const signals: CalibratedSignal[] = Object.entries(DECISION_SIGNALS_META).map(
    ([key, meta]) => {
      const ans = answers[key];
      const probability = typeof ans?.noul === "number" ? ans.noul : 0.1;
      const confidence = typeof ans?.confidence === "number" ? ans.confidence : 0.5;
      return {
        key,
        label: meta.label,
        probability,
        confidence,
        triggered: probability >= 0.58,
      };
    },
  );

  const maxSignalProb = signals.reduce((max, s) => Math.max(max, s.probability), 0);
  const avgTopTwo = [...signals]
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 2)
    .reduce((sum, s, _, arr) => sum + s.probability / arr.length, 0);

  const readinessAns = answers.deal_readiness;
  const rawScore = typeof readinessAns?.score === "number" ? readinessAns.score : 2;
  const readinessScore = Math.max(0, Math.min(4, rawScore));
  const readinessNormalizedRisk = 1 - readinessScore / 4;
  const overallRisk = Math.max(
    0.02,
    Math.min(0.99, maxSignalProb * 0.55 + avgTopTwo * 0.25 + readinessNormalizedRisk * 0.2),
  );

  const readinessLabels = [
    "Critical Dispute Risk",
    "High Ambiguity",
    "Needs Clarification",
    "Mostly Aligned",
    "Verified Safe to Lock",
  ];
  const readinessLabel = readinessLabels[Math.round(readinessScore)] ?? "Needs Clarification";

  const primaryChoice = answers.primary_hazard?.choice ?? "none_clear";
  const usage = (result as { usage?: { total_input_tokens?: number; total_output_tokens?: number } })
    .usage;

  return {
    overallRisk,
    readinessScore: Number((readinessScore + 1).toFixed(2)),
    readinessLabel,
    readinessConfidence:
      typeof readinessAns?.confidence === "number" ? readinessAns.confidence : 0.75,
    primaryHazard: primaryChoice,
    signals,
    inputTokens: usage?.total_input_tokens ?? 0,
    outputTokens: usage?.total_output_tokens ?? 0,
    model: DECISION_MODEL,
    latencyMs: Date.now() - started,
  };
}

export async function synthesizeSpeechTurn(params: {
  apiKey: string;
  text: string;
  languageCode: string;
  side: PartySide;
}): Promise<{ audioBase64: string; mimeType: string; latencyMs: number; model: string } | null> {
  const started = Date.now();
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  const voice = params.side === "A" ? "Charon" : "Aoede";

  try {
    const interaction = await ai.interactions.create({
      model: TTS_MODEL,
      input: params.text,
      response_modalities: ["audio"],
      generation_config: {
        speech_config: [{ voice, language: params.languageCode }],
      } as Record<string, unknown>,
    });

    if (interaction.output_audio?.data) {
      return {
        audioBase64: interaction.output_audio.data,
        mimeType: interaction.output_audio.mime_type || "audio/wav",
        latencyMs: Date.now() - started,
        model: TTS_MODEL,
      };
    }
    return null;
  } catch {
    return null;
  }
}
