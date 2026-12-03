import { describe, it, expect } from "vitest";
import { calculateQuestionScore } from "@/lib/quiz/scoring";
import { quizSettingsSchema } from "@/lib/quiz/schemas";

describe("Time-weighted scoring (90% correctness + 10% completion speed)", () => {
  it("awards 0 points for incorrect answers regardless of speed", () => {
    expect(
      calculateQuestionScore({
        maxPoints: 100,
        isCorrect: false,
        elapsedMs: 500,
        maxDurationSec: 30,
        scoringMode: "time_weighted",
      }),
    ).toEqual({ awardedPoints: 0, basePoints: 0, timeBonus: 0 });
  });

  it("awards 90% base + up to 10% speed bonus based on remaining time", () => {
    // Instant completion -> 90 + 10 = 100
    expect(
      calculateQuestionScore({
        maxPoints: 100,
        isCorrect: true,
        elapsedMs: 0,
        maxDurationSec: 30,
        scoringMode: "time_weighted",
      }),
    ).toEqual({ awardedPoints: 100, basePoints: 90, timeBonus: 10 });

    // Halfway through 30s (15s) -> 90 + 5 = 95
    expect(
      calculateQuestionScore({
        maxPoints: 100,
        isCorrect: true,
        elapsedMs: 15_000,
        maxDurationSec: 30,
        scoringMode: "time_weighted",
      }),
    ).toEqual({ awardedPoints: 95, basePoints: 90, timeBonus: 5 });

    // 10% of time used (3s of 30s) -> 90 + 9 = 99
    expect(
      calculateQuestionScore({
        maxPoints: 100,
        isCorrect: true,
        elapsedMs: 3_000,
        maxDurationSec: 30,
        scoringMode: "time_weighted",
      }),
    ).toEqual({ awardedPoints: 99, basePoints: 90, timeBonus: 9 });

    // At deadline t -> 90 + 0 = 90
    expect(
      calculateQuestionScore({
        maxPoints: 100,
        isCorrect: true,
        elapsedMs: 30_000,
        maxDurationSec: 30,
        scoringMode: "time_weighted",
      }),
    ).toEqual({ awardedPoints: 90, basePoints: 90, timeBonus: 0 });
  });

  it("supports fixed scoring mode and defaults to self_paced + time_weighted", () => {
    expect(
      calculateQuestionScore({
        maxPoints: 100,
        isCorrect: true,
        elapsedMs: 25_000,
        maxDurationSec: 30,
        scoringMode: "fixed",
      }),
    ).toEqual({ awardedPoints: 100, basePoints: 100, timeBonus: 0 });

    const defaults = quizSettingsSchema.parse({});
    expect(defaults.pacingMode).toBe("self_paced");
    expect(defaults.scoringMode).toBe("time_weighted");
  });
});
