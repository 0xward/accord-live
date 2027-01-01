import { GoogleGenAI, Modality } from "@google/genai";
import type {
  BilingualTerm,
  CalibratedAudit,
  CalibratedSignal,
  CounterOfferDraft,
  CounterOfferStance,
  DocumentContradiction,
  FinancialExposure,
  PartySide,
  ReferenceDocument,
  Utterance,
} from "./types";
import { computeCalibratedDriftRisk } from "./calibration";
import { getServerApiKeys, withKeyFailover } from "./key-pool";
import { SUPPORTED_LANGUAGES } from "./types";

export const FAST_COMPILER_MODEL =
  process.env.GEMINI_FAST_COMPILER_MODEL || "gemini-3.5-flash-lite";
export const COMPILER_MODEL = process.env.GEMINI_COMPILER_MODEL || "gemini-helium";
export const DECISION_MODEL = process.env.GEMINI_DECISION_MODEL || "gemini-decision-2";
export const TRANSLATE_MODEL =
  process.env.GEMINI_TRANSLATE_MODEL || "gemini-4-live-translate";
export const TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";

export function resolveApiKey(requestHeaderKey?: string | null): string | null {
  const header = requestHeaderKey?.trim();
  if (header && header.length >= 16) return header;
  return getServerApiKeys()[0] ?? null;
}

export function getServerKeyStatus(): {
  configured: boolean;
  count: number;
  failoverConfigured: boolean;
} {
  const keys = getServerApiKeys();
  return {
    configured: keys.length > 0,
    count: keys.length,
    failoverConfigured: keys.length > 1,
  };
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

  const authToken = await withKeyFailover(params.apiKey, async (activeKey) => {
    const ai = new GoogleGenAI({
      apiKey: activeKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    return ai.authTokens.create({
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

/**
 * Multimodal Reference Document Ingestor (PDF, Image, or Text) via gemini-helium Interactions API.
 */
const DOC_INGEST_SCHEMA = {
  type: "object",
  properties: {
    documentType: { type: "string" },
    currency: { type: "string", description: "3-letter ISO currency code such as USD, EUR, JPY, or IDR." },
    declaredDealValue: { type: "number", description: "Total commercial value declared in the document (in USD equivalent if foreign)." },
    summary: { type: "string" },
    clauses: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: { type: "string", description: "Section reference, e.g. '§1', 'Clause 3', or 'Line 2'." },
          topic: { type: "string" },
          verbatim: { type: "string", description: "Concise exact or faithfully extracted wording from the document." },
          implication: { type: "string", description: "Practical commercial/financial liability implication." },
        },
        required: ["section", "topic", "verbatim", "implication"],
      },
    },
  },
  required: ["documentType", "currency", "declaredDealValue", "summary", "clauses"],
};

export async function ingestReferenceDocument(params: {
  apiKey: string;
  fileName: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}): Promise<{ document: ReferenceDocument; latencyMs: number; model: string }> {
  const started = Date.now();

  const instructionText = [
    `Analyze the attached commercial document ("${params.fileName}") for a cross-language negotiation table.`,
    "Extract 3 to 8 binding commercial clauses (pricing, Incoterms/shipping, timelines, deposits/refunds, scope/IP, warranties, or exclusions) with exact section labels so spoken negotiations can be audited against this document in real time.",
    "Also estimate declaredDealValue as a number in the primary currency (default USD if ambiguous).",
  ].join("\n");

  const inputParts: Array<Record<string, unknown>> = [];
  if (params.base64Data && params.mimeType.startsWith("image/")) {
    inputParts.push({
      type: "image",
      data: params.base64Data,
      mime_type: params.mimeType,
    });
  } else if (params.base64Data && params.mimeType === "application/pdf") {
    inputParts.push({
      type: "document",
      data: params.base64Data,
      mime_type: "application/pdf",
    });
  } else if (params.textContent) {
    inputParts.push({
      type: "text",
      text: `Document content (${params.fileName}):\n${params.textContent.slice(0, 18000)}`,
    });
  }

  inputParts.push({ type: "text", text: instructionText });

  const interaction = await withKeyFailover(params.apiKey, async (activeKey) => {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    return ai.interactions.create({
      model: COMPILER_MODEL,
      input: inputParts as never,
      store: false,
      generation_config: {
        thinking_level: "low",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: DOC_INGEST_SCHEMA,
      },
    });
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini document ingestor returned an empty response.");
  }

  const parsed = JSON.parse(rawText) as {
    documentType: string;
    currency: string;
    declaredDealValue: number;
    summary: string;
    clauses: ReferenceDocument["clauses"];
  };

  return {
    document: {
      id: `doc-${Date.now()}`,
      fileName: params.fileName,
      documentType: parsed.documentType || "Commercial Document",
      currency: parsed.currency || "USD",
      declaredDealValue: Number(parsed.declaredDealValue) || 0,
      summary: parsed.summary || "",
      clauses: (parsed.clauses ?? []).slice(0, 8),
      source: "uploaded",
      uploadedAt: new Date().toISOString(),
    },
    latencyMs: Date.now() - started,
    model: COMPILER_MODEL,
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
          titleA: { type: "string" },
          titleB: { type: "string" },
          valueA: { type: "string" },
          valueB: { type: "string" },
          status: {
            type: "string",
            enum: ["proposed", "disputed", "locked"],
          },
          originalQuote: { type: "string" },
          translatedQuote: { type: "string" },
          hasAmbiguity: { type: "boolean" },
          guardHeadlineA: { type: "string" },
          guardHeadlineB: { type: "string" },
          guardWhyA: { type: "string" },
          guardWhyB: { type: "string" },
          contradictsDocument: {
            type: "boolean",
            description: "True if a spoken statement directly contradicts or omits a binding clause in the attached Reference Document.",
          },
          documentSection: { type: "string", description: "Exact section label from the Reference Document (e.g. 'Quote §2')." },
          documentExcerpt: { type: "string", description: "Short verbatim excerpt from the Reference Document clause being contradicted." },
          spokenClaim: { type: "string", description: "Short quote or paraphrase of the contradicting spoken claim." },
          conflictSummary: { type: "string", description: "1-sentence explanation of the Spoken vs Document contradiction." },
          options: {
            type: "array",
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
  contradictsDocument?: boolean;
  documentSection?: string;
  documentExcerpt?: string;
  spokenClaim?: string;
  conflictSummary?: string;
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
  referenceDocument?: ReferenceDocument | null;
}): Promise<CompiledTurnResult> {
  const started = Date.now();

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

  const docBlock = params.referenceDocument
    ? [
        `Attached Reference Document: "${params.referenceDocument.fileName}" (${params.referenceDocument.documentType}, Deal Value: ${params.referenceDocument.currency} ${params.referenceDocument.declaredDealValue})`,
        ...params.referenceDocument.clauses.map(
          (c) => `- [${c.section}] (${c.topic}): "${c.verbatim}" — Implication: ${c.implication}`,
        ),
        "",
      ].join("\n")
    : "";

  const prompt = [
    "You are the bilingual Accord Compiler inside AccordLive, a cross-language commercial negotiation table.",
    `Party A (${params.partyAName}) speaks ${langA} (${params.partyALang}).`,
    `Party B (${params.partyBName}) speaks ${langB} (${params.partyBLang}).`,
    "",
    docBlock,
    historyText ? `Prior conversation:\n${historyText}\n` : "This is the first utterance of the negotiation.\n",
    lockedTermsNote
      ? `Already LOCKED terms (preserve status="locked" and values unless explicitly renegotiated):\n${lockedTermsNote}\n`
      : "",
    `Latest utterance from Party ${params.side} (${speakerName}, speaking ${speakerLang}):`,
    `"${params.utteranceText}"`,
    params.existingTranslatedText
      ? `Live interpreter translation already produced (${targetLang}): "${params.existingTranslatedText}"`
      : `Translate this utterance faithfully into ${targetLang}.`,
    "",
    "Instructions:",
    `1. Return translatedText strictly in ${targetLang}, preserving exact numbers, currencies, and obligations.`,
    `2. Maintain 2 to 7 deduplicated structured deal terms with STRICT language separation: titleA and valueA MUST be written strictly in ${langA} (NEVER in ${langB}); titleB and valueB MUST be written strictly in ${langB} (NEVER in ${langA}).`,
    "3. Actively detect cross-language traps AND cross-check EVERY spoken statement against the Attached Reference Document (if present).",
    "4. If a spoken statement contradicts or diverges from a clause in the Reference Document (e.g., speaker assumes delivered/DDP or unlimited revisions or included utilities while the document says FOB, 3 rounds, or tenant-paid), set hasAmbiguity=true, status='disputed', contradictsDocument=true, and populate documentSection, documentExcerpt, spokenClaim, and conflictSummary!",
    "5. For every term with hasAmbiguity=true, provide exactly 2 concrete, mutually exclusive bilingual clarification options in options[].",
    "6. If a later utterance explicitly resolves a prior ambiguity without remaining conflict, update the value and set status='proposed' and hasAmbiguity=false.",
    "7. Keep all clause titles (<=5 words), values (<=18 words), and rationales crisp and concise for low-latency live negotiation.",
  ].join("\n");

  const interaction = await withKeyFailover(params.apiKey, async (activeKey) => {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    return ai.interactions.create({
      model: FAST_COMPILER_MODEL,
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: "minimal",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: COMPILER_RESPONSE_SCHEMA,
      },
    });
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
      let documentContradiction: DocumentContradiction | undefined;
      if (
        item.contradictsDocument &&
        params.referenceDocument &&
        item.documentSection &&
        item.documentExcerpt
      ) {
        documentContradiction = {
          documentName: params.referenceDocument.fileName,
          section: item.documentSection,
          documentExcerpt: item.documentExcerpt,
          spokenClaim: item.spokenClaim || item.originalQuote,
          conflictSummary:
            item.conflictSummary ||
            "Spoken expectation diverges from the attached commercial document.",
        };
      }

      term.guard = {
        id: `guard-${item.id}`,
        headlineA: item.guardHeadlineA || item.titleA,
        headlineB: item.guardHeadlineB || item.titleB,
        whyA: item.guardWhyA || "Potential cross-language ambiguity detected.",
        whyB: item.guardWhyB || "Potential cross-language ambiguity detected.",
        riskProbability: 0.78,
        confidence: 0.86,
        category: item.category,
        documentContradiction,
        options: item.options.slice(0, 2),
      };
    }

    return term;
  });

  return {
    translatedText: parsed.translatedText || params.existingTranslatedText || params.utteranceText,
    terms: compiledTerms,
    latencyMs: Date.now() - started,
    model: FAST_COMPILER_MODEL,
  };
}

const DECISION_SIGNALS_META: Record<
  string,
  { label: string; instructions: string; trueDescription: string; falseDescription: string }
> = {
  semantic_drift: {
    label: "Translation / Obligation Drift",
    instructions:
      "Is there STILL an UNRESOLVED gap between what one party committed to and what the other party assumes, ignoring any prior misunderstanding already marked LOCKED or RESOLVED?",
    trueDescription:
      "An active, unresolved phrase (like ready-to-ship vs delivered, flexible vs unlimited, or all-inclusive vs excluded) still creates conflicting expectations.",
    falseDescription:
      "Both parties share the same concrete understanding, or all earlier translation gaps have been explicitly RESOLVED and LOCKED in both languages.",
  },
  document_contradiction: {
    label: "Spoken vs. Document Conflict",
    instructions:
      "Is there STILL an UNRESOLVED conflict between current spoken expectations and the attached Reference Document (ignoring conflicts whose clause is now marked RESOLVED/LOCKED)?",
    trueDescription:
      "An unresolved spoken claim still contradicts shipping, customs, IP ownership, revision counts, utilities, or refunds in the written document.",
    falseDescription:
      "Current terms align with the Reference Document, or every prior spoken-vs-document conflict has been explicitly RESOLVED and LOCKED in both languages.",
  },
  delivery_incoterm_risk: {
    label: "Delivery & Liability Ambiguity",
    instructions:
      "Is responsibility for shipping, customs duties, handoff location, or delivery timing STILL unresolved or disputed right now?",
    trueDescription:
      "Missing Incoterms, unclear who pays freight/customs, or unresolved confusion between dispatch date and arrival date.",
    falseDescription:
      "Delivery handoff, shipping/customs payer, and timing are explicitly RESOLVED/LOCKED in both languages or not applicable to this deal.",
  },
  payment_refund_risk: {
    label: "Payment, Currency & Refund Trap",
    instructions:
      "Are deposit refundability, payment triggers, currency exchange risk, or cancellation penalties STILL unresolved or contested right now?",
    trueDescription:
      "Deposit terms, currency conversion, payment schedule, or refund rules remain vague or actively disputed.",
    falseDescription:
      "Currency, payment milestones, and deposit/cancellation rules are explicitly confirmed, RESOLVED/LOCKED, or not contested in this deal.",
  },
  hidden_cost_scope_trap: {
    label: "Unspoken Cost / Scope / IP Trap",
    instructions:
      "Are critical scope limits, intellectual property transfer conditions, utilities, taxes, or revision caps STILL unresolved or disputed right now?",
    trueDescription:
      "Material extras (taxes, utilities, extra revision rounds, source file IP ownership) remain unstated or actively mismatched.",
    falseDescription:
      "All material scope boundaries, extra costs, and revision/tax rules are explicitly settled and RESOLVED/LOCKED in both languages.",
  },
};

export async function auditNegotiationDecisions(params: {
  apiKey: string;
  partyALang: string;
  partyBLang: string;
  utterances: Utterance[];
  terms: BilingualTerm[];
  referenceDocument?: ReferenceDocument | null;
}): Promise<CalibratedAudit> {
  const started = Date.now();

  const docSummary = params.referenceDocument
    ? [
        `Reference Document (${params.referenceDocument.fileName}):`,
        ...params.referenceDocument.clauses.map(
          (c) => `  [${c.section}] ${c.verbatim}`,
        ),
        "",
      ].join("\n")
    : "";

  const transcriptBlock = params.utterances
    .map(
      (u, idx) =>
        `Turn ${idx + 1} [Party ${u.side} ${u.sourceLang}->${u.targetLang}]: Original="${u.originalText}" | Translated="${u.translatedText}"`,
    )
    .join("\n");

  const unresolvedCount = params.terms.filter(
    (t) => t.status === "disputed" && !t.guard?.resolvedOptionId,
  ).length;
  const resolvedTerms = params.terms.filter(
    (t) => Boolean(t.guard?.resolvedOptionId) || t.status === "locked",
  );

  const termsBlock = params.terms
    .map((t) => {
      const guardState = t.guard?.resolvedOptionId
        ? `RESOLVED_AND_LOCKED(${t.guard.resolvedOptionId})`
        : t.status === "disputed"
          ? "UNRESOLVED_DISPUTE"
          : t.status.toUpperCase();
      return `- [${t.category}] ${t.titleB}: "${t.valueB}" / (${params.partyALang}: "${t.valueA}") | status=${guardState}`;
    })
    .join("\n");

  const resolutionUpdateBlock =
    resolvedTerms.length > 0
      ? [
          "",
          `LATEST BILATERAL RESOLUTION ACTIONS (AUTHORITATIVE — these supersede earlier conflicting spoken statements; ${unresolvedCount} unresolved dispute(s) remaining):`,
          ...resolvedTerms.map(
            (t) =>
              `- BOTH PARTIES EXPLICITLY CONFIRMED & LOCKED [${t.titleB}]: "${t.valueB}" (${params.partyALang}: "${t.valueA}")`,
          ),
        ].join("\n")
      : "";

  const sharedInput = [
    "Audit the CURRENT commercial negotiation state for remaining UNRESOLVED misunderstanding or spoken-vs-document risk.",
    "IMPORTANT: Any clause marked RESOLVED_AND_LOCKED has been explicitly signed off in both languages by both parties and supersedes earlier spoken disagreements.",
    "",
    docSummary,
    "Historical spoken turns:",
    transcriptBlock || "(No spoken turns yet)",
    "",
    "Current bilingual accord terms:",
    termsBlock || "(No terms extracted yet)",
    resolutionUpdateBlock,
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
    instructions: "Which UNRESOLVED commercial dispute risk is the single most urgent to clarify right now?",
    criteria: {
      none_clear: "All material terms and prior disputes are explicitly RESOLVED_AND_LOCKED in both languages; no urgent dispute risk remains.",
      document_conflict: "An unresolved spoken expectation still directly contradicts a clause in the attached commercial document.",
      delivery_logistics: "Unresolved shipping, customs duties, Incoterms, or dispatch-vs-arrival confusion.",
      payment_deposit: "Unresolved currency, deposit refundability, payment timing, or cancellation terms.",
      scope_ip_extras: "Unresolved scope boundaries, revision limits, IP transfer timing, or unspoken utility/extra costs.",
    },
  };

  questions.deal_readiness = {
    type: "score",
    instructions: "Based on the CURRENT accord terms (where RESOLVED_AND_LOCKED clauses supersede earlier spoken conflicts), how safe is it for both parties to sign right now?",
    criteria: [
      "Critical dispute risk: major unresolved contradiction or spoken-vs-document conflict will almost certainly cause a costly dispute.",
      "High ambiguity: at least one core obligation (delivery, payment, or scope) remains unresolved and interpreted differently by each side.",
      "Moderate risk: basic numbers align, but key conditions (refunds, duties, or limits) still need explicit confirmation.",
      "Mostly clear: main obligations and prior disputes are resolved and locked, with only minor clarifications optional.",
      "Verified safe: all material obligations, written clauses, and prior conflicts are explicitly RESOLVED_AND_LOCKED in both languages.",
    ],
  };

  const result = await withKeyFailover(params.apiKey, async (activeKey) => {
    const ai = new GoogleGenAI({
      apiKey: activeKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    return ai.decisions.create({
      model: DECISION_MODEL,
      input: sharedInput,
      questions: questions as never,
    });
  });

  const answers = (result.answers ?? {}) as Record<
    string,
    {
      type?: string;
      noul?: number;
      choice?: string;
      score?: number;
      confidence?: number;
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

  const readinessAns = answers.deal_readiness;
  const rawScore = typeof readinessAns?.score === "number" ? readinessAns.score : 2;
  const { overallRisk, readinessScore, readinessLabel } = computeCalibratedDriftRisk(
    signals,
    rawScore,
  );

  const primaryChoice = answers.primary_hazard?.choice ?? "none_clear";
  const usage = (result as { usage?: { total_input_tokens?: number; total_output_tokens?: number } })
    .usage;

  return {
    overallRisk,
    readinessScore,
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

/**
 * Live Financial Exposure & Landed-Cost Calculator grounded with Google Search via gemini-helium.
 */
const EXPOSURE_SCHEMA = {
  type: "object",
  properties: {
    currency: { type: "string", description: "Always USD unless explicitly denominated otherwise." },
    dealTotal: { type: "number" },
    atRiskAmount: { type: "number", description: "Total estimated dollar amount exposed by the unresolved ambiguities/contradictions." },
    percentOfDeal: { type: "number", description: "Percentage of total deal value at risk (0 to 100)." },
    marginWarning: { type: "string", description: "One crisp, concrete sentence explaining the real-world financial consequence if left unresolved." },
    breakdown: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          estimatedAmount: { type: "number" },
          rationale: { type: "string" },
        },
        required: ["label", "estimatedAmount", "rationale"],
      },
    },
  },
  required: ["currency", "dealTotal", "atRiskAmount", "percentOfDeal", "marginWarning", "breakdown"],
};

export async function calculateFinancialExposure(params: {
  apiKey: string;
  dealTitle: string;
  terms: BilingualTerm[];
  referenceDocument?: ReferenceDocument | null;
}): Promise<FinancialExposure | null> {
  const activeDisputes = params.terms.filter(
    (t) => t.status === "disputed" && t.guard && !t.guard.resolvedOptionId,
  );
  if (activeDisputes.length === 0) return null;

  const started = Date.now();

  const disputeText = activeDisputes
    .map((t) => {
      const docNote = t.guard?.documentContradiction
        ? ` | Document contradiction (${t.guard.documentContradiction.section}): ${t.guard.documentContradiction.conflictSummary}`
        : "";
      return `- [${t.category}] ${t.titleB}: ${t.valueB} | Ambiguity: ${t.guard?.whyB}${docNote}`;
    })
    .join("\n");

  const prompt = [
    `Calculate the realistic commercial financial exposure (in USD) of the unresolved ambiguities in this cross-border deal: "${params.dealTitle}".`,
    params.referenceDocument
      ? `Reference document declared value: ${params.referenceDocument.currency} ${params.referenceDocument.declaredDealValue}. Summary: ${params.referenceDocument.summary}`
      : "",
    "All current terms:",
    params.terms.map((t) => `- ${t.titleB}: ${t.valueB}`).join("\n"),
    "",
    "Active unresolved disputes/contradictions:",
    disputeText,
    "",
    "Use realistic 2026/2027 commercial market rates (e.g., ocean LCL freight Indonesia-to-US, US furniture customs duties, hourly studio design overage, Bali villa electricity/forfeited deposit) and return 2 to 4 concrete cost breakdown items whose sum equals atRiskAmount.",
  ]
    .filter(Boolean)
    .join("\n");

  let groundedWithSearch = true;
  let sources: Array<{ title: string; url: string }> = [];
  let rawText: string | null = null;
  let usedModel = COMPILER_MODEL;

  try {
    // Attempt live Google Search grounding on gemini-helium with a 5.5s budget
    const interaction = await Promise.race([
      withKeyFailover(params.apiKey, async (activeKey) => {
        const ai = new GoogleGenAI({ apiKey: activeKey });
        return ai.interactions.create({
          model: COMPILER_MODEL,
          input: prompt,
          store: false,
          generation_config: {
            thinking_level: "low",
          },
          tools: [{ type: "google_search" }],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: EXPOSURE_SCHEMA,
          },
        });
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("search-timeout")), 5_500),
      ),
    ]);
    rawText = interaction.output_text ?? null;

    const steps = (interaction as { steps?: Array<{ type?: string; result?: unknown }> }).steps ?? [];
    for (const step of steps) {
      if (step.type === "google_search_result" && Array.isArray(step.result)) {
        for (const item of step.result as Array<{ title?: string; url?: string }>) {
          if (item.title && item.url) {
            sources.push({ title: item.title, url: item.url });
          }
        }
      }
    }
    sources = sources.slice(0, 3);
  } catch {
    // Fast structured fallback on gemini-3.5-flash-lite (~1s) so $ AT RISK always populates reliably
    groundedWithSearch = false;
    usedModel = FAST_COMPILER_MODEL;
    const interaction = await withKeyFailover(params.apiKey, async (activeKey) => {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      return ai.interactions.create({
        model: FAST_COMPILER_MODEL,
        input: prompt,
        store: false,
        generation_config: {
          thinking_level: "minimal",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: EXPOSURE_SCHEMA,
        },
      });
    });
    rawText = interaction.output_text ?? null;
  }

  if (!rawText) return null;

  const parsed = JSON.parse(rawText) as {
    currency?: string;
    dealTotal?: number;
    atRiskAmount?: number;
    percentOfDeal?: number;
    marginWarning?: string;
    breakdown?: FinancialExposure["breakdown"];
  };

  const dealTotal = Math.max(
    1,
    Number(parsed.dealTotal) || params.referenceDocument?.declaredDealValue || 7500,
  );
  const atRiskAmount = Math.max(0, Math.round(Number(parsed.atRiskAmount) || 0));
  const percentOfDeal = Number(((atRiskAmount / dealTotal) * 100).toFixed(1));

  return {
    currency: parsed.currency || "USD",
    dealTotal,
    atRiskAmount,
    percentOfDeal,
    marginWarning:
      parsed.marginWarning ||
      "Unresolved ambiguity creates significant unexpected liability on this order.",
    breakdown: (parsed.breakdown ?? []).slice(0, 4),
    sources,
    groundedWithSearch,
    model: usedModel,
    latencyMs: Date.now() - started,
  };
}

/**
 * Diplomatic Counter-Offer Voice Co-Pilot (gemini-3.5-flash-lite + gemini-3.8-flash-lite-tts).
 */
const COUNTER_OFFER_SCHEMA = {
  type: "object",
  properties: {
    stanceLabel: { type: "string" },
    spokenForCounterparty: {
      type: "string",
      description:
        "Polite, culturally fluent, commercially firm 2-sentence spoken counter-offer in Party B's language ready to be played aloud.",
    },
    meaningForOrigin: {
      type: "string",
      description: "Faithful back-translation in Party A's language so Party A knows exactly what is being proposed.",
    },
    revisedClauseA: { type: "string", description: "Updated concise binding clause text in Party A's language." },
    revisedClauseB: { type: "string", description: "Updated concise binding clause text in Party B's language." },
    projectedSavingsNote: { type: "string", description: "Short statement of how this counter-offer protects margin or eliminates ambiguity." },
  },
  required: [
    "stanceLabel",
    "spokenForCounterparty",
    "meaningForOrigin",
    "revisedClauseA",
    "revisedClauseB",
    "projectedSavingsNote",
  ],
};

export async function generateDiplomaticCounterOffer(params: {
  apiKey: string;
  partyALang: string;
  partyBLang: string;
  partyAName: string;
  partyBName: string;
  term: BilingualTerm;
  stance: CounterOfferStance;
  exposure?: FinancialExposure | null;
  synthesizeAudio?: boolean;
}): Promise<CounterOfferDraft> {
  const started = Date.now();

  const langA = getLanguageLabel(params.partyALang);
  const langB = getLanguageLabel(params.partyBLang);

  const stanceGuide: Record<CounterOfferStance, string> = {
    "protect-margin":
      "Politely uphold Party A's original quoted margin and terms (e.g. FOB/revision cap/excluded utility), offering transparency and goodwill without absorbing hidden costs.",
    "split-cost":
      "Propose a fair 50/50 split or shared compromise (e.g. CIF / shared freight or 1 extra courtesy revision) to keep the deal moving while capping downside risk.",
    "inclusive-upgrade":
      "Offer the counterparty's preferred all-inclusive convenience (e.g. DDP door-to-door / extended revisions / inclusive utilities) at a transparently adjusted price that protects Party A's full margin.",
  };

  const prompt = [
    `You are a diplomatic cross-border commercial advisor helping ${params.partyAName} (${langA}) respond to ${params.partyBName} (${langB}).`,
    `Disputed term: ${params.term.titleB} — Current A: "${params.term.valueA}" | Current B: "${params.term.valueB}".`,
    params.term.guard?.whyB ? `Ambiguity / trap: ${params.term.guard.whyB}` : "",
    params.term.guard?.documentContradiction
      ? `Written document (${params.term.guard.documentContradiction.section}): "${params.term.guard.documentContradiction.documentExcerpt}"`
      : "",
    params.exposure
      ? `Estimated financial exposure at stake: ${params.exposure.currency} ${params.exposure.atRiskAmount} (${params.exposure.percentOfDeal}% of deal value).`
      : "",
    `Chosen negotiation stance: ${params.stance} — ${stanceGuide[params.stance]}`,
    "",
    "STRICT LANGUAGE ASSIGNMENT (DO NOT SWAP):",
    `- spokenForCounterparty: MUST be written strictly in ${langB} (2 respectful, commercially firm spoken sentences addressed to ${params.partyBName}).`,
    `- meaningForOrigin: MUST be written strictly in ${langA} (faithful back-translation for ${params.partyAName}).`,
    `- revisedClauseA: MUST be written strictly in ${langA} (Party A's language — NEVER ${langB}).`,
    `- revisedClauseB: MUST be written strictly in ${langB} (Party B's language — NEVER ${langA}).`,
  ]
    .filter(Boolean)
    .join("\n");

  const interaction = await withKeyFailover(params.apiKey, async (activeKey) => {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    return ai.interactions.create({
      model: FAST_COMPILER_MODEL,
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: "minimal",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: COUNTER_OFFER_SCHEMA,
      },
    });
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini counter-offer generator returned an empty response.");
  }

  const parsed = JSON.parse(rawText) as {
    stanceLabel: string;
    spokenForCounterparty: string;
    meaningForOrigin: string;
    revisedClauseA: string;
    revisedClauseB: string;
    projectedSavingsNote: string;
  };

  const tts =
    params.synthesizeAudio !== false
      ? await Promise.race([
          synthesizeSpeechTurn({
            apiKey: params.apiKey,
            text: parsed.spokenForCounterparty,
            languageCode: params.partyBLang,
            side: "A",
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 6_500)),
        ])
      : null;

  return {
    stance: params.stance,
    stanceLabel: parsed.stanceLabel,
    spokenForCounterparty: parsed.spokenForCounterparty,
    meaningForOrigin: parsed.meaningForOrigin,
    revisedClauseA: parsed.revisedClauseA,
    revisedClauseB: parsed.revisedClauseB,
    projectedSavingsNote: parsed.projectedSavingsNote,
    audioBase64: tts?.audioBase64,
    audioMimeType: tts?.mimeType,
    model: FAST_COMPILER_MODEL,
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
  const voice = params.side === "A" ? "Charon" : "Aoede";

  try {
    const interaction = await withKeyFailover(params.apiKey, async (activeKey) => {
      const ai = new GoogleGenAI({
        apiKey: activeKey,
        httpOptions: { apiVersion: "v1beta" },
      });
      return ai.interactions.create({
        model: TTS_MODEL,
        input: params.text,
        store: false,
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ voice }],
        } as Record<string, unknown>,
      });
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
