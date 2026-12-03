import { describe, it, expect } from "vitest";
import { rankIndividuals, rankTeams } from "@/lib/quiz/ranking";

describe("Quiz ranking", () => {
  it("computes competition ties and stable ordering for individuals including zero scores", () => {
    const ranked = rankIndividuals([
      {
        publicStudentId: "s3",
        displayName: "Charlie",
        teamNumber: 1,
        totalPoints: 0,
        correctCount: 0,
        answeredCount: 0,
      },
      {
        publicStudentId: "s2",
        displayName: "Bob",
        teamNumber: 2,
        totalPoints: 200,
        correctCount: 2,
        answeredCount: 2,
      },
      {
        publicStudentId: "s1",
        displayName: "Alice",
        teamNumber: 1,
        totalPoints: 200,
        correctCount: 2,
        answeredCount: 2,
      },
    ]);

    expect(ranked.map((r) => [r.displayName, r.rank, r.totalPoints])).toEqual([
      ["Alice", 1, 200],
      ["Bob", 1, 200],
      ["Charlie", 3, 0],
    ]);
  });

  it("ranks unequal team sizes fairly in average mode vs sum mode, with empty teams unranked", () => {
    const students = [
      // Team 1: 4 members, 1200 total => 300 avg
      { publicStudentId: "a1", displayName: "A1", teamNumber: 1, totalPoints: 300, correctCount: 3, answeredCount: 3 },
      { publicStudentId: "a2", displayName: "A2", teamNumber: 1, totalPoints: 300, correctCount: 3, answeredCount: 3 },
      { publicStudentId: "a3", displayName: "A3", teamNumber: 1, totalPoints: 300, correctCount: 3, answeredCount: 3 },
      { publicStudentId: "a4", displayName: "A4", teamNumber: 1, totalPoints: 300, correctCount: 3, answeredCount: 3 },
      // Team 2: 2 members, 800 total => 400 avg
      { publicStudentId: "b1", displayName: "B1", teamNumber: 2, totalPoints: 400, correctCount: 4, answeredCount: 4 },
      { publicStudentId: "b2", displayName: "B2", teamNumber: 2, totalPoints: 400, correctCount: 4, answeredCount: 4 },
    ];

    const avgBoards = rankTeams(students, "average");
    expect(avgBoards[0].teamNumber).toBe(2);
    expect(avgBoards[0].rank).toBe(1);
    expect(avgBoards[0].averagePoints).toBe(400);
    expect(avgBoards[1].teamNumber).toBe(1);
    expect(avgBoards[1].rank).toBe(2);
    expect(avgBoards[1].averagePoints).toBe(300);
    // Teams 3..10 have 0 members -> unranked (rank: null)
    expect(avgBoards.slice(2).every((t) => t.rank === null)).toBe(true);

    const sumBoards = rankTeams(students, "sum");
    expect(sumBoards[0].teamNumber).toBe(1);
    expect(sumBoards[0].rank).toBe(1);
    expect(sumBoards[1].teamNumber).toBe(2);
    expect(sumBoards[1].rank).toBe(2);
  });

  it("handles exact fraction ties via cross-multiplication without rounding errors", () => {
    const students = [
      // Team 3: 3 members, 100 total (33.333...)
      { publicStudentId: "c1", displayName: "C1", teamNumber: 3, totalPoints: 100, correctCount: 1, answeredCount: 1 },
      { publicStudentId: "c2", displayName: "C2", teamNumber: 3, totalPoints: 0, correctCount: 0, answeredCount: 0 },
      { publicStudentId: "c3", displayName: "C3", teamNumber: 3, totalPoints: 0, correctCount: 0, answeredCount: 0 },
      // Team 5: 6 members, 200 total (33.333...)
      { publicStudentId: "d1", displayName: "D1", teamNumber: 5, totalPoints: 200, correctCount: 2, answeredCount: 2 },
      { publicStudentId: "d2", displayName: "D2", teamNumber: 5, totalPoints: 0, correctCount: 0, answeredCount: 0 },
      { publicStudentId: "d3", displayName: "D3", teamNumber: 5, totalPoints: 0, correctCount: 0, answeredCount: 0 },
      { publicStudentId: "d4", displayName: "D4", teamNumber: 5, totalPoints: 0, correctCount: 0, answeredCount: 0 },
      { publicStudentId: "d5", displayName: "D5", teamNumber: 5, totalPoints: 0, correctCount: 0, answeredCount: 0 },
      { publicStudentId: "d6", displayName: "D6", teamNumber: 5, totalPoints: 0, correctCount: 0, answeredCount: 0 },
    ];

    const boards = rankTeams(students, "average");
    expect(boards[0].teamNumber).toBe(3);
    expect(boards[0].rank).toBe(1);
    expect(boards[1].teamNumber).toBe(5);
    expect(boards[1].rank).toBe(1);
  });
});
