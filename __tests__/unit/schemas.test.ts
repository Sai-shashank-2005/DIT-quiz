import { describe, it, expect } from "vitest";
import {
  teamNumberSchema,
  questionInputSchema,
  quizSettingsSchema,
  joinQuizRequestSchema,
  submitAnswerRequestSchema,
} from "@/lib/quiz/schemas";

describe("Quiz schemas", () => {
  it("enforces team numbers 1..10 integers only", () => {
    for (let i = 1; i <= 10; i++) {
      expect(teamNumberSchema.safeParse(i).success).toBe(true);
    }
    expect(teamNumberSchema.safeParse(0).success).toBe(false);
    expect(teamNumberSchema.safeParse(11).success).toBe(false);
    expect(teamNumberSchema.safeParse(1.5).success).toBe(false);
    expect(teamNumberSchema.safeParse("1").success).toBe(false);
  });

  it("requires four distinct ordered options A-D and valid correctOptionId", () => {
    const valid = questionInputSchema.safeParse({
      prompt: "What does CPU stand for?",
      options: [
        { id: "A", text: "Central Processing Unit" },
        { id: "B", text: "Computer Personal Unit" },
        { id: "C", text: "Central Power Utility" },
        { id: "D", text: "Control Processing User" },
      ],
      correctOptionId: "A",
      durationSec: 30,
      points: 100,
    });
    expect(valid.success).toBe(true);

    const dupOptions = questionInputSchema.safeParse({
      prompt: "Duplicate options?",
      options: [
        { id: "A", text: "Same Answer" },
        { id: "B", text: "  same   answer " },
        { id: "C", text: "Option C" },
        { id: "D", text: "Option D" },
      ],
      correctOptionId: "A",
    });
    expect(dupOptions.success).toBe(false);

    const wrongKey = questionInputSchema.safeParse({
      prompt: "Wrong key?",
      options: [
        { id: "A", text: "1" },
        { id: "B", text: "2" },
        { id: "C", text: "3" },
        { id: "D", text: "4" },
      ],
      correctOptionId: "E",
    });
    expect(wrongKey.success).toBe(false);
  });

  it("enforces duration bounds 5..300 and defaults", () => {
    const defaults = quizSettingsSchema.parse({});
    expect(defaults.defaultDurationSec).toBe(30);
    expect(defaults.defaultPoints).toBe(100);
    expect(defaults.rankingMode).toBe("average");
    expect(defaults.showCorrectness).toBe("after_end");

    expect(
      quizSettingsSchema.safeParse({ defaultDurationSec: 4 }).success,
    ).toBe(false);
    expect(
      quizSettingsSchema.safeParse({ defaultDurationSec: 301 }).success,
    ).toBe(false);
  });

  it("validates student join and answer submission payloads", () => {
    expect(
      joinQuizRequestSchema.safeParse({
        token: "a".repeat(24),
        displayName: "Alice",
        teamNumber: 3,
        acknowledgedRules: true,
      }).success,
    ).toBe(true);

    expect(
      joinQuizRequestSchema.safeParse({
        token: "a".repeat(24),
        displayName: "Alice",
        teamNumber: 3,
        acknowledgedRules: false,
      }).success,
    ).toBe(false);

    expect(
      submitAnswerRequestSchema.safeParse({
        roundId: "round-1",
        selectedOptionId: "C",
        requestId: "550e8400-e29b-41d4-a716-446655440000",
      }).success,
    ).toBe(true);
  });
});
