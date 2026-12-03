import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  buildQuestionsTemplateXlsx,
  parseQuizWorkbookBuffer,
} from "@/lib/quiz/xlsx-parser";

function makeWorkbookBuffer(
  rows: Record<string, unknown>[],
  sheetName = "Questions",
): Buffer {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("XLSX quiz parser", () => {
  it("roundtrips the generated Questions template", () => {
    const buf = buildQuestionsTemplateXlsx();
    const res = parseQuizWorkbookBuffer(buf);
    expect(res.errors).toEqual([]);
    expect(res.questions).toHaveLength(2);
    expect(res.questions[0].correctOptionId).toBe("A");
    expect(res.questions[1].correctOptionId).toBe("C");
    expect(res.checksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it("normalizes headers and resolves exact option text as correct answer", () => {
    const buf = makeWorkbookBuffer([
      {
        "  question  ": "Capital of France?",
        "option a": "Berlin",
        "Option B": "Paris",
        "option  c": "Rome",
        "OPTION D": "Madrid",
        "Correct Answer": "  paris ",
      },
    ]);
    const res = parseQuizWorkbookBuffer(buf);
    expect(res.errors).toEqual([]);
    expect(res.questions[0].correctOptionId).toBe("B");
  });

  it("rejects missing required headers and duplicate normalized headers", () => {
    const missingBuf = makeWorkbookBuffer([
      { Question: "Q?", "Option A": "1", "Option B": "2" },
    ]);
    const missingRes = parseQuizWorkbookBuffer(missingBuf);
    expect(missingRes.errors.some((e) => e.code === "MISSING_REQUIRED_HEADER")).toBe(
      true,
    );

    const ws = XLSX.utils.aoa_to_sheet([
      ["Question", "question", "Option A", "Option B", "Option C", "Option D", "Correct Answer"],
      ["Q?", "Q2?", "1", "2", "3", "4", "A"],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Questions");
    const dupBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const dupRes = parseQuizWorkbookBuffer(dupBuf);
    expect(dupRes.errors.some((e) => e.code === "DUPLICATE_HEADER")).toBe(true);
  });

  it("rejects numeric ambiguity in Correct Answer, invalid durations, duplicate Question IDs, and duplicate options", () => {
    const buf = makeWorkbookBuffer([
      {
        Question: "Q1",
        "Option A": "Same",
        "Option B": "same",
        "Option C": "C",
        "Option D": "D",
        "Correct Answer": "1",
        "Time Seconds": 3,
        "Question ID": "ID1",
      },
      {
        Question: "Q2",
        "Option A": "1",
        "Option B": "2",
        "Option C": "3",
        "Option D": "4",
        "Correct Answer": "A",
        "Time Seconds": 30,
        "Question ID": "id1",
      },
    ]);
    const res = parseQuizWorkbookBuffer(buf);
    const codes = new Set(res.errors.map((e) => e.code));
    expect(codes.has("DUPLICATE_OPTION")).toBe(true);
    expect(codes.has("INVALID_CORRECT_OPTION")).toBe(true);
    expect(codes.has("INVALID_DURATION")).toBe(true);
    expect(codes.has("DUPLICATE_QUESTION_ID")).toBe(true);
  });

  it("rejects cells containing Excel formulas", () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["Question", "Option A", "Option B", "Option C", "Option D", "Correct Answer"],
      ["Q1", "1", "2", "3", "4", "A"],
    ]);
    ws["B2"] = { t: "n", f: "1+1", v: 2 };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Questions");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const res = parseQuizWorkbookBuffer(buf);
    expect(res.errors[0]?.code).toBe("FORMULA_NOT_ALLOWED");
  });

  it("rejects empty workbooks and non-xlsx payloads", () => {
    const emptyWs = XLSX.utils.aoa_to_sheet([]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, emptyWs, "Questions");
    const emptyBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    expect(parseQuizWorkbookBuffer(emptyBuf).errors.length).toBeGreaterThan(0);

    expect(
      parseQuizWorkbookBuffer(Buffer.from("not-a-zip")).errors[0]?.code,
    ).toBe("INVALID_XLSX_FORMAT");
  });
});
