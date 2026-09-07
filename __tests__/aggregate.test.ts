import { describe, it, expect } from "vitest";
import { aggregateScores, type Score } from "@/lib/aggregate";

function makeScore(overrides: Partial<Score> = {}): Score {
  return {
    participantId: "p1",
    judgeName: "Judge A",
    criteriaA: 4,
    criteriaB: 3,
    criteriaC: 5,
    criteriaD: 4,
    criteriaE: 0,
    total: 16,
    feedback: "Good work",
    ...overrides,
  };
}

describe("aggregateScores", () => {
  it("computes correct averages for multiple judges", () => {
    const scores: Score[] = [
      makeScore({
        judgeName: "A",
        criteriaA: 4,
        criteriaB: 3,
        criteriaC: 5,
        criteriaD: 4,
        criteriaE: 0,
        total: 16,
      }),
      makeScore({
        judgeName: "B",
        criteriaA: 2,
        criteriaB: 4,
        criteriaC: 3,
        criteriaD: 3,
        criteriaE: 0,
        total: 12,
      }),
    ];

    const result = aggregateScores(scores);
    const p1 = result.get("p1")!;

    expect(p1.avgCriteriaA).toBe(3);
    expect(p1.avgCriteriaB).toBe(3.5);
    expect(p1.avgCriteriaC).toBe(4);
    expect(p1.avgCriteriaD).toBe(3.5);
    expect(p1.avgTotal).toBe(14);
    expect(p1.judgeCount).toBe(2);
  });

  it("returns empty map for empty scores", () => {
    const result = aggregateScores([]);
    expect(result.size).toBe(0);
  });

  it("returns raw scores when single judge", () => {
    const scores: Score[] = [
      makeScore({
        criteriaA: 5,
        criteriaB: 4,
        criteriaC: 3,
        criteriaD: 2,
        criteriaE: 0,
        total: 14,
      }),
    ];

    const result = aggregateScores(scores);
    const p1 = result.get("p1")!;

    expect(p1.avgCriteriaA).toBe(5);
    expect(p1.avgCriteriaB).toBe(4);
    expect(p1.avgCriteriaC).toBe(3);
    expect(p1.avgCriteriaD).toBe(2);
    expect(p1.judgeCount).toBe(1);
  });

  it("groups by participantId", () => {
    const scores: Score[] = [
      makeScore({ participantId: "p1", judgeName: "A", total: 16 }),
      makeScore({
        participantId: "p2",
        judgeName: "A",
        criteriaA: 3,
        total: 14,
      }),
      makeScore({ participantId: "p1", judgeName: "B", total: 16 }),
    ];

    const result = aggregateScores(scores);
    expect(result.size).toBe(2);
    expect(result.get("p1")!.judgeCount).toBe(2);
    expect(result.get("p2")!.judgeCount).toBe(1);
  });

  it("collects feedbacks from judges", () => {
    const scores: Score[] = [
      makeScore({ judgeName: "A", feedback: "Great" }),
      makeScore({ judgeName: "B", feedback: "" }),
      makeScore({ judgeName: "C", feedback: "Needs work" }),
    ];

    const result = aggregateScores(scores);
    const feedbacks = result.get("p1")!.feedbacks;

    expect(feedbacks).toHaveLength(2);
    expect(feedbacks[0]).toEqual({ judgeName: "A", text: "Great" });
    expect(feedbacks[1]).toEqual({ judgeName: "C", text: "Needs work" });
  });
});
