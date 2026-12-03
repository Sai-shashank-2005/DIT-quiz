import crypto from "node:crypto";
import * as XLSX from "xlsx";
import {
  OPTION_IDS,
  normalizeOptionText,
  type OptionId,
  type QuestionInput,
} from "@/lib/quiz/schemas";

export const MAX_XLSX_COMPRESSED_BYTES = 5 * 1024 * 1024; // 5 MiB
export const MAX_XLSX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MiB
export const MAX_ZIP_ENTRIES = 250;
export const MAX_QUESTIONS_PER_IMPORT = 500;

export interface ImportRowError {
  row: number;
  column: string;
  code: string;
  message: string;
}

export interface ImportWarning {
  row: number;
  code: string;
  message: string;
}

export interface ParsedImportQuestion extends QuestionInput {
  externalId: string | null;
}

export interface XlsxParseResult {
  questions: ParsedImportQuestion[];
  errors: ImportRowError[];
  warnings: ImportWarning[];
  checksum: string;
}

const HEADER_ALIASES: Record<string, string> = {
  question: "Question",
  prompt: "Question",
  "question text": "Question",
  "option a": "Option A",
  a: "Option A",
  "option b": "Option B",
  b: "Option B",
  "option c": "Option C",
  c: "Option C",
  "option d": "Option D",
  d: "Option D",
  "correct answer": "Correct Answer",
  correct: "Correct Answer",
  answer: "Correct Answer",
  "correct option": "Correct Answer",
  "question id": "Question ID",
  id: "Question ID",
  "time seconds": "Time Seconds",
  time: "Time Seconds",
  duration: "Time Seconds",
  "duration seconds": "Time Seconds",
  points: "Points",
  score: "Points",
  explanation: "Explanation",
};

const REQUIRED_COLUMNS = [
  "Question",
  "Option A",
  "Option B",
  "Option C",
  "Option D",
  "Correct Answer",
] as const;

export function normalizeHeaderName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Inspect ZIP central directory / local headers before handing buffer to XLSX
 * to enforce compression/entry limits and reject macros or external links.
 */
export function validateXlsxZipBuffer(buffer: Buffer): ImportRowError | null {
  if (buffer.length === 0) {
    return {
      row: 0,
      column: "File",
      code: "EMPTY_FILE",
      message: "Uploaded workbook is empty.",
    };
  }
  if (buffer.length > MAX_XLSX_COMPRESSED_BYTES) {
    return {
      row: 0,
      column: "File",
      code: "FILE_TOO_LARGE",
      message: "Workbook exceeds the 5 MiB size limit.",
    };
  }
  // ZIP local file header signature PK\x03\x04
  if (
    buffer.length < 22 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    return {
      row: 0,
      column: "File",
      code: "INVALID_XLSX_FORMAT",
      message: "File must be a valid .xlsx workbook.",
    };
  }

  // Locate End of Central Directory (EOCD) signature PK\x05\x06
  let eocdOffset = -1;
  const searchStart = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= searchStart; i--) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return {
      row: 0,
      column: "File",
      code: "INVALID_ZIP_STRUCTURE",
      message: "Workbook archive structure is invalid.",
    };
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > MAX_ZIP_ENTRIES) {
    return {
      row: 0,
      column: "File",
      code: "TOO_MANY_ZIP_ENTRIES",
      message: "Workbook contains too many internal archive entries.",
    };
  }
  if (cdOffset + cdSize > buffer.length) {
    return {
      row: 0,
      column: "File",
      code: "CORRUPT_ZIP_DIRECTORY",
      message: "Workbook central directory is out of bounds.",
    };
  }

  let offset = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (
      offset + 46 > buffer.length ||
      buffer[offset] !== 0x50 ||
      buffer[offset + 1] !== 0x4b ||
      buffer[offset + 2] !== 0x01 ||
      buffer[offset + 3] !== 0x02
    ) {
      return {
        row: 0,
        column: "File",
        code: "CORRUPT_ZIP_ENTRY",
        message: "Workbook archive entry header is invalid.",
      };
    }

    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const nameEnd = offset + 46 + nameLen;
    if (nameEnd > buffer.length) {
      return {
        row: 0,
        column: "File",
        code: "CORRUPT_ZIP_ENTRY",
        message: "Workbook archive entry filename is truncated.",
      };
    }

    const fileName = buffer.toString("utf8", offset + 46, nameEnd).toLowerCase();
    totalUncompressed += uncompressedSize;

    if (totalUncompressed > MAX_XLSX_UNCOMPRESSED_BYTES) {
      return {
        row: 0,
        column: "File",
        code: "UNCOMPRESSED_LIMIT_EXCEEDED",
        message: "Workbook uncompressed contents exceed 50 MiB safety limit.",
      };
    }

    if (
      fileName.includes("vbaproject") ||
      fileName.endsWith(".bin") ||
      fileName.includes("activex")
    ) {
      return {
        row: 0,
        column: "File",
        code: "MACROS_NOT_ALLOWED",
        message: "Macro-enabled or binary embedded objects are not allowed.",
      };
    }

    offset = nameEnd + extraLen + commentLen;
  }

  // Reject external relationship references inside raw XML chunks
  const rawAscii = buffer.toString("latin1");
  if (/TargetMode\s*=\s*["']External["']/i.test(rawAscii)) {
    return {
      row: 0,
      column: "File",
      code: "EXTERNAL_LINKS_NOT_ALLOWED",
      message: "Workbooks containing external links are not allowed.",
    };
  }

  return null;
}

function resolveCorrectOption(
  rawValue: string,
  options: { id: OptionId; text: string }[],
): OptionId | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (upper === "A" || upper === "B" || upper === "C" || upper === "D") {
    return upper;
  }

  // Reject numeric ambiguity (1..4) or multiple answers (A,B / A/B)
  if (/^[0-9]+$/.test(trimmed)) return null;

  const norm = normalizeOptionText(trimmed);
  const matches = options.filter((o) => normalizeOptionText(o.text) === norm);
  if (matches.length === 1) {
    return matches[0].id;
  }
  return null;
}

export function parseQuizWorkbookBuffer(buffer: Buffer): XlsxParseResult {
  const zipErr = validateXlsxZipBuffer(buffer);
  if (zipErr) {
    return { questions: [], errors: [zipErr], warnings: [], checksum: "" };
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: "buffer",
      cellFormula: true,
      cellHTML: false,
      cellStyles: false,
      WTF: false,
    });
  } catch {
    return {
      questions: [],
      errors: [
        {
          row: 0,
          column: "File",
          code: "UNREADABLE_XLSX",
          message: "Could not read .xlsx workbook.",
        },
      ],
      warnings: [],
      checksum: "",
    };
  }

  if (workbook.SheetNames.length === 0) {
    return {
      questions: [],
      errors: [
        {
          row: 0,
          column: "Sheet",
          code: "NO_SHEETS",
          message: "Workbook contains no sheets.",
        },
      ],
      warnings: [],
      checksum: "",
    };
  }

  const questionsSheetName =
    workbook.SheetNames.find(
      (name) => name.trim().toLowerCase() === "questions",
    ) ?? (workbook.SheetNames.length === 1 ? workbook.SheetNames[0] : null);

  if (!questionsSheetName) {
    return {
      questions: [],
      errors: [
        {
          row: 0,
          column: "Sheet",
          code: "MISSING_QUESTIONS_SHEET",
          message: 'Expected a sheet named "Questions".',
        },
      ],
      warnings: [],
      checksum: "",
    };
  }

  const sheet = workbook.Sheets[questionsSheetName];
  if (!sheet || !sheet["!ref"]) {
    return {
      questions: [],
      errors: [
        {
          row: 0,
          column: "Sheet",
          code: "EMPTY_SHEET",
          message: "Questions sheet is empty.",
        },
      ],
      warnings: [],
      checksum: "",
    };
  }

  const errors: ImportRowError[] = [];
  const warnings: ImportWarning[] = [];

  // Inspect raw cells for formulas before reading matrix
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  for (let r = range.s.r; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (cell && cell.f) {
        errors.push({
          row: r + 1,
          column: XLSX.utils.encode_col(c),
          code: "FORMULA_NOT_ALLOWED",
          message: "Formulas are not permitted in imported workbooks.",
        });
      }
    }
  }
  if (errors.length > 0) {
    return { questions: [], errors, warnings, checksum: "" };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });

  if (matrix.length === 0) {
    return {
      questions: [],
      errors: [
        {
          row: 1,
          column: "Header",
          code: "EMPTY_SHEET",
          message: "Header row is missing.",
        },
      ],
      warnings: [],
      checksum: "",
    };
  }

  const headerRow = matrix[0] ?? [];
  const columnMap = new Map<string, number>();
  const seenNormalizedHeaders = new Set<string>();

  for (let c = 0; c < headerRow.length; c++) {
    const rawHeader = String(headerRow[c] ?? "");
    const norm = normalizeHeaderName(rawHeader);
    if (!norm) continue;

    if (seenNormalizedHeaders.has(norm)) {
      errors.push({
        row: 1,
        column: rawHeader.trim(),
        code: "DUPLICATE_HEADER",
        message: `Duplicate header "${rawHeader.trim()}".`,
      });
      continue;
    }
    seenNormalizedHeaders.add(norm);

    const canonical = HEADER_ALIASES[norm];
    if (canonical) {
      if (columnMap.has(canonical)) {
        errors.push({
          row: 1,
          column: rawHeader.trim(),
          code: "DUPLICATE_HEADER",
          message: `Duplicate column mapped to "${canonical}".`,
        });
      } else {
        columnMap.set(canonical, c);
      }
    }
  }

  for (const reqCol of REQUIRED_COLUMNS) {
    if (!columnMap.has(reqCol)) {
      errors.push({
        row: 1,
        column: reqCol,
        code: "MISSING_REQUIRED_HEADER",
        message: `Missing required column "${reqCol}".`,
      });
    }
  }

  if (errors.length > 0) {
    return { questions: [], errors, warnings, checksum: "" };
  }

  const questions: ParsedImportQuestion[] = [];
  const seenExternalIds = new Set<string>();
  const seenPromptSignatures = new Map<string, number>();

  for (let rowIdx = 1; rowIdx < matrix.length; rowIdx++) {
    const excelRowNum = rowIdx + 1;
    const rowCells = matrix[rowIdx] ?? [];
    const isFullyBlank = rowCells.every(
      (cell) => String(cell ?? "").trim() === "",
    );
    if (isFullyBlank) continue;

    if (questions.length >= MAX_QUESTIONS_PER_IMPORT) {
      errors.push({
        row: excelRowNum,
        column: "Row",
        code: "MAX_QUESTIONS_EXCEEDED",
        message: `Maximum ${MAX_QUESTIONS_PER_IMPORT} questions per workbook exceeded.`,
      });
      break;
    }

    const readCell = (colName: string): string => {
      const idx = columnMap.get(colName);
      if (idx === undefined) return "";
      return String(rowCells[idx] ?? "").trim();
    };

    const prompt = readCell("Question");
    const optA = readCell("Option A");
    const optB = readCell("Option B");
    const optC = readCell("Option C");
    const optD = readCell("Option D");
    const rawCorrect = readCell("Correct Answer");
    const externalId = readCell("Question ID") || null;
    const rawDuration = readCell("Time Seconds");
    const rawPoints = readCell("Points");
    const explanation = readCell("Explanation") || null;

    let rowHasError = false;

    if (!prompt) {
      errors.push({
        row: excelRowNum,
        column: "Question",
        code: "REQUIRED_FIELD",
        message: "Question text is required.",
      });
      rowHasError = true;
    } else if (prompt.length > 1000) {
      errors.push({
        row: excelRowNum,
        column: "Question",
        code: "MAX_LENGTH_EXCEEDED",
        message: "Question must be 1000 characters or fewer.",
      });
      rowHasError = true;
    }

    const rawOptions: [string, string, string, string] = [
      optA,
      optB,
      optC,
      optD,
    ];
    const optionColNames = [
      "Option A",
      "Option B",
      "Option C",
      "Option D",
    ] as const;
    const normOptSet = new Set<string>();

    for (let i = 0; i < 4; i++) {
      const val = rawOptions[i];
      const colName = optionColNames[i];
      if (!val) {
        errors.push({
          row: excelRowNum,
          column: colName,
          code: "REQUIRED_FIELD",
          message: `${colName} is required.`,
        });
        rowHasError = true;
      } else if (val.length > 300) {
        errors.push({
          row: excelRowNum,
          column: colName,
          code: "MAX_LENGTH_EXCEEDED",
          message: `${colName} must be 300 characters or fewer.`,
        });
        rowHasError = true;
      } else {
        const normVal = normalizeOptionText(val);
        if (normOptSet.has(normVal)) {
          errors.push({
            row: excelRowNum,
            column: colName,
            code: "DUPLICATE_OPTION",
            message: `${colName} duplicates another option on this row.`,
          });
          rowHasError = true;
        }
        normOptSet.add(normVal);
      }
    }

    const options = OPTION_IDS.map((id, idx) => ({
      id,
      text: rawOptions[idx],
    }));

    const correctOptionId = resolveCorrectOption(rawCorrect, options);
    if (!correctOptionId) {
      errors.push({
        row: excelRowNum,
        column: "Correct Answer",
        code: "INVALID_CORRECT_OPTION",
        message: "Expected A, B, C or D.",
      });
      rowHasError = true;
    }

    let durationSec: number | null = null;
    if (rawDuration) {
      if (!/^\d+$/.test(rawDuration)) {
        errors.push({
          row: excelRowNum,
          column: "Time Seconds",
          code: "INVALID_DURATION",
          message: "Time Seconds must be an integer between 5 and 300.",
        });
        rowHasError = true;
      } else {
        const num = Number(rawDuration);
        if (num < 5 || num > 300) {
          errors.push({
            row: excelRowNum,
            column: "Time Seconds",
            code: "INVALID_DURATION",
            message: "Time Seconds must be between 5 and 300.",
          });
          rowHasError = true;
        } else {
          durationSec = num;
        }
      }
    }

    let points: number | null = null;
    if (rawPoints) {
      if (!/^\d+$/.test(rawPoints)) {
        errors.push({
          row: excelRowNum,
          column: "Points",
          code: "INVALID_POINTS",
          message: "Points must be an integer between 1 and 10000.",
        });
        rowHasError = true;
      } else {
        const num = Number(rawPoints);
        if (num < 1 || num > 10000) {
          errors.push({
            row: excelRowNum,
            column: "Points",
            code: "INVALID_POINTS",
            message: "Points must be between 1 and 10000.",
          });
          rowHasError = true;
        } else {
          points = num;
        }
      }
    }

    if (explanation && explanation.length > 2000) {
      errors.push({
        row: excelRowNum,
        column: "Explanation",
        code: "MAX_LENGTH_EXCEEDED",
        message: "Explanation must be 2000 characters or fewer.",
      });
      rowHasError = true;
    }

    if (externalId) {
      const normId = externalId.toLowerCase();
      if (seenExternalIds.has(normId)) {
        errors.push({
          row: excelRowNum,
          column: "Question ID",
          code: "DUPLICATE_QUESTION_ID",
          message: `Duplicate Question ID "${externalId}".`,
        });
        rowHasError = true;
      }
      seenExternalIds.add(normId);
    }

    if (!rowHasError && correctOptionId) {
      const sig = [
        normalizeOptionText(prompt),
        ...options.map((o) => normalizeOptionText(o.text)),
      ].join("|");
      const firstRow = seenPromptSignatures.get(sig);
      if (firstRow !== undefined) {
        warnings.push({
          row: excelRowNum,
          code: "DUPLICATE_PROMPT_WARNING",
          message: `Identical question and options already appeared on row ${firstRow}.`,
        });
      } else {
        seenPromptSignatures.set(sig, excelRowNum);
      }

      questions.push({
        ...(externalId ? { id: externalId } : {}),
        externalId,
        prompt,
        options,
        correctOptionId,
        durationSec,
        points,
        explanation,
      });
    }
  }

  if (errors.length === 0 && questions.length === 0) {
    errors.push({
      row: 2,
      column: "Question",
      code: "NO_QUESTIONS",
      message: "Workbook contains no question rows.",
    });
  }

  const checksum =
    errors.length === 0
      ? crypto
          .createHash("sha256")
          .update(JSON.stringify(questions))
          .digest("hex")
      : "";

  return { questions, errors, warnings, checksum };
}

export function buildQuestionsTemplateXlsx(): Buffer {
  const rows = [
    {
      Question: "What does CPU stand for?",
      "Option A": "Central Processing Unit",
      "Option B": "Computer Personal Unit",
      "Option C": "Central Power Utility",
      "Option D": "Control Processing User",
      "Correct Answer": "A",
      "Question ID": "Q1",
      "Time Seconds": 30,
      Points: 100,
      Explanation: "CPU executes instructions.",
    },
    {
      Question: "Which protocol secures web traffic?",
      "Option A": "FTP",
      "Option B": "HTTP",
      "Option C": "HTTPS",
      "Option D": "SMTP",
      "Correct Answer": "C",
      "Question ID": "Q2",
      "Time Seconds": 20,
      Points: 100,
      Explanation: "",
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Questions");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
