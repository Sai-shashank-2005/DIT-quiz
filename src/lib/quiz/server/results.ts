import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { rankIndividuals, type RosterStudentStat } from "@/lib/quiz/ranking";
import {
  quizSettingsSchema,
  type OptionId,
  type RunState,
} from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";
import { getCachedPublishedVersion } from "@/lib/quiz/server/version-cache";

export interface StudentQuestionBreakdown {
  questionNumber: number;
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  selectedOptionId: OptionId | null;
  correctOptionId: OptionId;
  isCorrect: boolean;
  awardedPoints: number;
  basePoints?: number;
  timeBonus?: number;
  responseTimeMs?: number | null;
  maxPoints: number;
  explanation: string | null;
}

export async function getStudentOwnResults(
  quizId: string,
  runId: string,
  uid: string,
) {
  const supabase = getSupabaseAdmin();

  const [{ data: quizRow }, { data: runRow }, { data: studentRow }] =
    await Promise.all([
      supabase
        .from("quizzes")
        .select("title, settings")
        .eq("id", quizId)
        .maybeSingle(),
      supabase
        .from("quiz_runs")
        .select("*")
        .eq("id", runId)
        .eq("quiz_id", quizId)
        .maybeSingle(),
      supabase
        .from("quiz_run_students")
        .select("*")
        .eq("run_id", runId)
        .eq("uid", uid)
        .maybeSingle(),
    ]);

  if (!quizRow || !runRow) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }
  if (!studentRow || studentRow.status !== "active") {
    throw new AppError("FORBIDDEN", "Not enrolled in this quiz run");
  }

  const state = runRow.state as RunState;
  const settings = quizSettingsSchema.parse(
    runRow.settings_snapshot ?? quizRow.settings ?? {},
  );

  const allowAfterClose = settings.showCorrectness === "after_close";
  const selfPacedStudentDone =
    settings.pacingMode === "self_paced" && Boolean(studentRow.completed_at);

  if (state !== "ended" && !allowAfterClose) {
    throw new AppError(
      "QUIZ_CLOSED",
      "Results will be available after the host ends the quiz.",
    );
  }
  if (
    state !== "ended" &&
    settings.pacingMode === "self_paced" &&
    !selfPacedStudentDone
  ) {
    throw new AppError(
      "QUIZ_CLOSED",
      "Complete all questions to view your results.",
    );
  }

  const versionId = runRow.version_id as string;
  const [version, roundsRes, answersRes] = await Promise.all([
    getCachedPublishedVersion(quizId, versionId),
    supabase
      .from("quiz_rounds")
      .select("id, round_index, status, question_id")
      .eq("run_id", runId)
      .order("round_index", { ascending: true }),
    supabase
      .from("quiz_answers")
      .select("*")
      .eq("run_id", runId)
      .eq("student_uid", uid),
  ]);

  const showAllRounds =
    state === "ended" || (allowAfterClose && selfPacedStudentDone);
  const visibleRounds = (roundsRes.data ?? []).filter(
    (r) => showAllRounds || r.status === "closed",
  );

  if (!showAllRounds && visibleRounds.length === 0) {
    throw new AppError(
      "QUIZ_CLOSED",
      "No closed rounds yet to display results.",
    );
  }

  const visibleRoundIds = new Set(visibleRounds.map((r) => r.id as string));
  const roundIndexById = new Map<string, number>();
  for (const r of visibleRounds) {
    roundIndexById.set(r.id as string, r.round_index as number);
  }

  const answerByIndex = new Map<number, Record<string, unknown>>();
  for (const a of answersRes.data ?? []) {
    if (!showAllRounds && !visibleRoundIds.has(a.round_id as string)) continue;
    const idx = roundIndexById.get(a.round_id as string);
    if (idx !== undefined) {
      answerByIndex.set(idx, a as Record<string, unknown>);
    } else if (typeof a.question_id === "string") {
      const canonIdx = version.orderedQuestionIds.indexOf(a.question_id);
      if (canonIdx >= 0) answerByIndex.set(canonIdx, a as Record<string, unknown>);
    }
  }

  let totalPoints = 0;
  let correctCount = 0;
  let answeredCount = 0;
  const breakdown: StudentQuestionBreakdown[] = [];
  const visibleIndices = new Set(
    visibleRounds.map((r) => r.round_index as number),
  );

  for (let idx = 0; idx < version.orderedQuestionIds.length; idx++) {
    if (!showAllRounds && !visibleIndices.has(idx)) continue;
    const qId = version.orderedQuestionIds[idx];
    const q = version.questionsById.get(qId);
    if (!q) continue;

    const ans = answerByIndex.get(idx);
    const selectedOptionId = ans ? (ans.selected_option_id as OptionId) : null;
    const isCorrect = ans ? ans.is_correct === true : false;
    const awardedPoints = ans ? (ans.awarded_points as number) ?? 0 : 0;
    const basePoints =
      ans && typeof ans.base_points === "number"
        ? (ans.base_points as number)
        : undefined;
    const timeBonus =
      ans && typeof ans.time_bonus === "number"
        ? (ans.time_bonus as number)
        : undefined;
    const responseTimeMs =
      ans && typeof ans.response_time_ms === "number"
        ? (ans.response_time_ms as number)
        : null;

    if (ans) {
      answeredCount++;
      if (isCorrect) correctCount++;
      totalPoints += awardedPoints;
    }

    breakdown.push({
      questionNumber: idx + 1,
      prompt: q.prompt,
      options: q.options,
      selectedOptionId,
      correctOptionId: q.correctOptionId,
      isCorrect,
      awardedPoints,
      basePoints,
      timeBonus,
      responseTimeMs,
      maxPoints: q.points ?? settings.defaultPoints,
      explanation: q.explanation,
    });
  }

  const totalQuestions = showAllRounds
    ? version.orderedQuestionIds.length
    : visibleRounds.length;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  let rank: number | null = null;
  if (runRow.leaderboard_mode !== "hidden") {
    const { data: allStudents } = await supabase
      .from("quiz_run_students")
      .select(
        "public_student_id, display_name, team_number, total_points, correct_count, answered_count",
      )
      .eq("run_id", runId)
      .eq("status", "active");

    const roster: RosterStudentStat[] = (allStudents ?? []).map((s) => ({
      publicStudentId: s.public_student_id as string,
      displayName: s.display_name as string,
      teamNumber: s.team_number as number,
      totalPoints: (s.total_points as number) ?? 0,
      correctCount: (s.correct_count as number) ?? 0,
      answeredCount: (s.answered_count as number) ?? 0,
    }));
    const ranked = rankIndividuals(roster, settings.teamNames);
    rank =
      ranked.find((r) => r.publicStudentId === studentRow.public_student_id)
        ?.rank ?? null;
  }

  return {
    quizTitle: quizRow.title as string,
    student: {
      displayName: studentRow.display_name as string,
      teamNumber: studentRow.team_number as number,
      publicStudentId: studentRow.public_student_id as string,
    },
    totalPoints,
    correctCount,
    answeredCount,
    unansweredCount,
    rank,
    breakdown,
  };
}
