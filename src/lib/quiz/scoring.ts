import type { ScoringMode } from "@/lib/quiz/schemas";

export interface ScoreCalculationInput {
  maxPoints: number;
  isCorrect: boolean;
  elapsedMs: number;
  maxDurationSec: number;
  scoringMode?: ScoringMode;
}

export interface ScoreCalculationResult {
  awardedPoints: number;
  basePoints: number;
  timeBonus: number;
}

/**
 * Compute question score:
 * - In "time_weighted" mode: 90% of maxPoints for a correct answer, plus up to 10%
 *   scaled linearly by remaining time out of maxDurationSec.
 * - In "fixed" mode: 100% of maxPoints for a correct answer.
 * - Wrong or unanswered submissions always receive 0 points.
 */
export function calculateQuestionScore(
  input: ScoreCalculationInput,
): ScoreCalculationResult {
  if (!input.isCorrect || input.maxPoints <= 0) {
    return { awardedPoints: 0, basePoints: 0, timeBonus: 0 };
  }

  const mode = input.scoringMode ?? "time_weighted";
  if (mode === "fixed") {
    return {
      awardedPoints: input.maxPoints,
      basePoints: input.maxPoints,
      timeBonus: 0,
    };
  }

  const basePoints = Math.round(input.maxPoints * 0.9);
  const maxTimeBonus = Math.max(0, input.maxPoints - basePoints);
  const maxDurationMs = Math.max(1, input.maxDurationSec * 1000);
  const clampedElapsedMs = Math.max(0, Math.min(maxDurationMs, input.elapsedMs));
  const remainingFraction = (maxDurationMs - clampedElapsedMs) / maxDurationMs;
  const timeBonus = Math.round(maxTimeBonus * remainingFraction);

  return {
    awardedPoints: basePoints + timeBonus,
    basePoints,
    timeBonus,
  };
}
