import type { CalibratedSignal } from "./types";

const READINESS_LABELS = [
  "Critical Dispute Risk",
  "High Ambiguity",
  "Needs Clarification",
  "Mostly Aligned",
  "Verified Safe to Lock",
] as const;

export interface CalibratedRiskSummary {
  overallRisk: number;
  readinessScore: number;
  readinessLabel: string;
}

/**
 * Pure deterministic aggregation of Gemini Decisions API outputs into
 * AccordLive's calibrated Drift Risk percentage and 1–5 readiness rubric.
 *
 * Formula: 0.55 * max(P_signals) + 0.25 * avg(top_2_P_signals) + 0.20 * (1 - readiness / 4)
 * Clamped to [0.02, 0.99].
 */
export function computeCalibratedDriftRisk(
  signals: Pick<CalibratedSignal, "probability">[],
  rawReadinessScore: number,
): CalibratedRiskSummary {
  const clampedSignals = signals.map((s) =>
    Math.max(0, Math.min(1, Number.isFinite(s.probability) ? s.probability : 0.1)),
  );

  const maxSignalProb = clampedSignals.reduce((max, p) => Math.max(max, p), 0);
  const topTwo = [...clampedSignals].sort((a, b) => b - a).slice(0, 2);
  const avgTopTwo =
    topTwo.length > 0
      ? topTwo.reduce((sum, p) => sum + p, 0) / topTwo.length
      : 0;

  const safeRaw = Number.isFinite(rawReadinessScore) ? rawReadinessScore : 2;
  const clampedReadiness = Math.max(0, Math.min(4, safeRaw));
  const readinessNormalizedRisk = 1 - clampedReadiness / 4;

  const overallRisk = Math.max(
    0.02,
    Math.min(
      0.99,
      maxSignalProb * 0.55 + avgTopTwo * 0.25 + readinessNormalizedRisk * 0.2,
    ),
  );

  const readinessLabel =
    READINESS_LABELS[Math.round(clampedReadiness)] ?? "Needs Clarification";

  return {
    overallRisk,
    readinessScore: Number((clampedReadiness + 1).toFixed(2)),
    readinessLabel,
  };
}
