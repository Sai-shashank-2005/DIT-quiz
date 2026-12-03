import * as XLSX from "xlsx";
import {
  rankIndividuals,
  rankTeams,
  type RosterStudentStat,
} from "@/lib/quiz/ranking";
import {
  buildDefaultTeamNames,
  type OptionId,
  type RankingMode,
} from "@/lib/quiz/schemas";

export function escapeFormulaCell(value: string): string {
  if (!value) return "";
  const first = value[0];
  if (
    first === "=" ||
    first === "+" ||
    first === "-" ||
    first === "@" ||
    first === "\t" ||
    first === "\r"
  ) {
    return `'${value}`;
  }
  return value;
}

export interface ExportQuestionInfo {
  id: string;
  order: number;
  prompt: string;
  correctOptionId: OptionId;
  points: number;
}

export interface ExportAnswerInfo {
  roundIndex: number;
  studentUid: string;
  selectedOptionId: OptionId;
  isCorrect: boolean;
  awardedPoints: number;
}

export interface ExportStudentInfo {
  uid: string;
  publicStudentId: string;
  displayName: string;
  teamNumber: number;
  status: "active" | "removed";
}

export interface BuildRunExportInput {
  quizTitle: string;
  runId: string;
  versionId: string;
  rankingMode: RankingMode;
  teamNames: Record<string, string>;
  startedAt: string | null;
  endedAt: string | null;
  students: ExportStudentInfo[];
  questions: ExportQuestionInfo[];
  answers: ExportAnswerInfo[];
}

export function buildRunExportWorkbook(input: BuildRunExportInput): Buffer {
  const activeStudents = input.students.filter((s) => s.status === "active");
  const totalQuestions = input.questions.length;
  const resolvedTeamNames = buildDefaultTeamNames(input.teamNames);

  // Build per-student canonical tallies from accepted answer documents
  const studentTally = new Map<
    string,
    { totalPoints: number; correctCount: number; answeredCount: number }
  >();
  for (const s of activeStudents) {
    studentTally.set(s.uid, {
      totalPoints: 0,
      correctCount: 0,
      answeredCount: 0,
    });
  }

  for (const a of input.answers) {
    const t = studentTally.get(a.studentUid);
    if (!t) continue;
    t.totalPoints += a.awardedPoints;
    t.correctCount += a.isCorrect ? 1 : 0;
    t.answeredCount += 1;
  }

  const rosterStats: RosterStudentStat[] = activeStudents.map((s) => {
    const t = studentTally.get(s.uid)!;
    return {
      publicStudentId: s.publicStudentId,
      displayName: s.displayName,
      teamNumber: s.teamNumber,
      totalPoints: t.totalPoints,
      correctCount: t.correctCount,
      answeredCount: t.answeredCount,
    };
  });

  const individualRanks = rankIndividuals(rosterStats, resolvedTeamNames);
  const teamRanks = rankTeams(
    rosterStats,
    input.rankingMode,
    resolvedTeamNames,
  );

  // Sheet 1: Individual Results
  const individualRows = individualRanks.map((row) => {
    const wrong = Math.max(0, row.answeredCount - row.correctCount);
    const unanswered = Math.max(0, totalQuestions - row.answeredCount);
    const accuracy =
      row.answeredCount > 0
        ? Math.round((row.correctCount / row.answeredCount) * 10000) / 100
        : 0;
    return {
      Rank: row.rank,
      "Student Name": escapeFormulaCell(row.displayName),
      "Team Number": row.teamNumber,
      "Team Name": escapeFormulaCell(row.teamName),
      "Total Points": row.totalPoints,
      Correct: row.correctCount,
      Wrong: wrong,
      Unanswered: unanswered,
      "Accuracy Percent": accuracy,
    };
  });

  // Sheet 2: Team Results
  const teamRows = teamRanks.map((row) => ({
    Rank: row.rank ?? "Unranked",
    "Team Number": row.teamNumber,
    "Team Name": escapeFormulaCell(row.teamName),
    "Member Count": row.memberCount,
    "Total Points": row.totalPoints,
    "Average Points": row.averagePoints,
  }));

  // Sheet 3: Question Analytics
  const activeUidSet = new Set(activeStudents.map((s) => s.uid));
  const questionRows = input.questions.map((q, idx) => {
    const roundAnswers = input.answers.filter(
      (a) => a.roundIndex === idx && activeUidSet.has(a.studentUid),
    );
    const counts: Record<OptionId, number> = { A: 0, B: 0, C: 0, D: 0 };
    let correctCount = 0;
    for (const a of roundAnswers) {
      counts[a.selectedOptionId] = (counts[a.selectedOptionId] ?? 0) + 1;
      if (a.isCorrect) correctCount++;
    }
    const unanswered = Math.max(0, activeStudents.length - roundAnswers.length);
    const correctPercent =
      roundAnswers.length > 0
        ? Math.round((correctCount / roundAnswers.length) * 10000) / 100
        : 0;

    return {
      "Question Number": idx + 1,
      Question: escapeFormulaCell(q.prompt),
      "Correct Option": q.correctOptionId,
      "A Count": counts.A,
      "B Count": counts.B,
      "C Count": counts.C,
      "D Count": counts.D,
      Unanswered: unanswered,
      "Correct Percent": correctPercent,
    };
  });

  // Sheet 4: Run Metadata
  const metadataRows = [
    {
      "Quiz Title": escapeFormulaCell(input.quizTitle),
      "Run ID": escapeFormulaCell(input.runId),
      "Version ID": escapeFormulaCell(input.versionId),
      "Ranking Mode": input.rankingMode,
      "Started At": input.startedAt ?? "",
      "Ended At": input.endedAt ?? "",
    },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(individualRows),
    "Individual Results",
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(teamRows),
    "Team Results",
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(questionRows),
    "Question Analytics",
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(metadataRows),
    "Run Metadata",
  );

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
