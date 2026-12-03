import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  buildRunExportWorkbook,
  escapeFormulaCell,
} from "@/lib/quiz/export-builder";

describe("Quiz XLSX export", () => {
  it("escapes formula-like prefixes", () => {
    expect(escapeFormulaCell("=1+1")).toBe("'=1+1");
    expect(escapeFormulaCell("+CMD")).toBe("'+CMD");
    expect(escapeFormulaCell("-2")).toBe("'-2");
    expect(escapeFormulaCell("@SUM")).toBe("'@SUM");
    expect(escapeFormulaCell("Alice")).toBe("Alice");
  });

  it("reconciles canonical answers into all four workbook sheets without UIDs", () => {
    const buf = buildRunExportWorkbook({
      quizTitle: "Science Quiz",
      runId: "run-123",
      versionId: "ver-1",
      rankingMode: "average",
      teamNames: { "1": "Alpha" },
      startedAt: "2026-12-03T10:00:00.000Z",
      endedAt: "2026-12-03T10:15:00.000Z",
      students: [
        {
          uid: "secret-uid-1",
          publicStudentId: "pub-1",
          displayName: "=MALICIOUS()",
          teamNumber: 1,
          status: "active",
        },
        {
          uid: "secret-uid-2",
          publicStudentId: "pub-2",
          displayName: "Bob",
          teamNumber: 2,
          status: "active",
        },
      ],
      questions: [
        { id: "q1", order: 0, prompt: "2+2?", correctOptionId: "B", points: 100 },
        { id: "q2", order: 1, prompt: "Sky color?", correctOptionId: "A", points: 100 },
      ],
      answers: [
        {
          roundIndex: 0,
          studentUid: "secret-uid-1",
          selectedOptionId: "B",
          isCorrect: true,
          awardedPoints: 100,
        },
        {
          roundIndex: 0,
          studentUid: "secret-uid-2",
          selectedOptionId: "C",
          isCorrect: false,
          awardedPoints: 0,
        },
      ],
    });

    const wb = XLSX.read(buf, { type: "buffer" });
    expect(wb.SheetNames).toEqual([
      "Individual Results",
      "Team Results",
      "Question Analytics",
      "Run Metadata",
    ]);

    const indRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets["Individual Results"],
    );
    expect(indRows[0]["Student Name"]).toBe("'=MALICIOUS()");
    expect(indRows[0]["Total Points"]).toBe(100);
    expect(indRows[0]["Unanswered"]).toBe(1);
    expect(indRows[0]["Accuracy Percent"]).toBe(100);
    expect(JSON.stringify(indRows)).not.toContain("secret-uid-");
  });
});
