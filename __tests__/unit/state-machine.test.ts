import { describe, it, expect } from "vitest";
import {
  computeRemainingSeconds,
  isWithinServerDeadline,
  validateRunTransition,
} from "@/lib/quiz/state-machine";

describe("Quiz run state machine & timing", () => {
  it("enforces expectedRevision and valid start guards", () => {
    expect(
      validateRunTransition({
        currentState: "lobby",
        action: "start",
        currentRevision: 1,
        expectedRevision: 0,
        questionIndex: -1,
        questionCount: 3,
        enrolledCount: 2,
      }).errorCode,
    ).toBe("CONFLICT");

    expect(
      validateRunTransition({
        currentState: "lobby",
        action: "start",
        currentRevision: 0,
        expectedRevision: 0,
        questionIndex: -1,
        questionCount: 3,
        enrolledCount: 0,
      }).errorCode,
    ).toBe("VALIDATION_ERROR");

    const ok = validateRunTransition({
      currentState: "lobby",
      action: "start",
      currentRevision: 0,
      expectedRevision: 0,
      questionIndex: -1,
      questionCount: 3,
      enrolledCount: 2,
    });
    expect(ok).toEqual({
      ok: true,
      nextState: "question_open",
      nextQuestionIndex: 0,
    });
  });

  it("enforces close -> nextQuestion -> end transitions and final leaderboard guard", () => {
    expect(
      validateRunTransition({
        currentState: "question_open",
        action: "nextQuestion",
        currentRevision: 1,
        expectedRevision: 1,
        questionIndex: 0,
        questionCount: 2,
        enrolledCount: 2,
      }).ok,
    ).toBe(false);

    expect(
      validateRunTransition({
        currentState: "question_closed",
        action: "nextQuestion",
        currentRevision: 2,
        expectedRevision: 2,
        questionIndex: 0,
        questionCount: 2,
        enrolledCount: 2,
      }),
    ).toEqual({
      ok: true,
      nextState: "question_open",
      nextQuestionIndex: 1,
    });

    expect(
      validateRunTransition({
        currentState: "question_closed",
        action: "nextQuestion",
        currentRevision: 4,
        expectedRevision: 4,
        questionIndex: 1,
        questionCount: 2,
        enrolledCount: 2,
      }).ok,
    ).toBe(false);

    expect(
      validateRunTransition({
        currentState: "question_closed",
        action: "setLeaderboardMode",
        currentRevision: 2,
        expectedRevision: 2,
        questionIndex: 0,
        questionCount: 2,
        enrolledCount: 2,
        mode: "final",
      }).ok,
    ).toBe(false);

    expect(
      validateRunTransition({
        currentState: "ended",
        action: "setLeaderboardMode",
        currentRevision: 5,
        expectedRevision: 5,
        questionIndex: 1,
        questionCount: 2,
        enrolledCount: 2,
        mode: "final",
      }).ok,
    ).toBe(true);
  });

  it("computes remaining seconds and strict server deadline boundaries", () => {
    expect(computeRemainingSeconds(10_000, 9_001)).toBe(1);
    expect(computeRemainingSeconds(10_000, 10_000)).toBe(0);
    expect(computeRemainingSeconds(10_000, 12_000)).toBe(0);

    expect(isWithinServerDeadline(1000, 1000, 5000)).toBe(true);
    expect(isWithinServerDeadline(4999, 1000, 5000)).toBe(true);
    expect(isWithinServerDeadline(5000, 1000, 5000)).toBe(false);
    expect(isWithinServerDeadline(999, 1000, 5000)).toBe(false);
  });
});
