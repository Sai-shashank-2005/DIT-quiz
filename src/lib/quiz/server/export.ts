import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { quizSettingsSchema, type OptionId } from "@/lib/quiz/schemas";
import {
  buildRunExportWorkbook,
  type ExportAnswerInfo,
  type ExportQuestionInfo,
  type ExportStudentInfo,
} from "@/lib/quiz/export-builder";
import { AppError } from "@/lib/quiz/server/http";
import {
  requireOwnedQuiz,
  serializeTimestamp,
} from "@/lib/quiz/server/quizzes";
import { getCachedPublishedVersion } from "@/lib/quiz/server/version-cache";

export async function exportQuizRunXlsx(
  quizId: string,
  runId: string,
  ownerUid: string,
): Promise<Buffer> {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const { data: runData, error: rErr } = await supabase
    .from("quiz_runs")
    .select("*")
    .eq("id", runId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (rErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load quiz run");
  }
  if (!runData) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const versionId = runData.version_id as string;
  const settings = quizSettingsSchema.parse(
    runData.settings_snapshot ?? quizData.settings ?? {},
  );

  const [version, studentsRes, roundsRes, answersRes] = await Promise.all([
    getCachedPublishedVersion(quizId, versionId),
    supabase
      .from("quiz_run_students")
      .select("uid, public_student_id, display_name, team_number, status")
      .eq("run_id", runId),
    supabase
      .from("quiz_rounds")
      .select("id, round_index")
      .eq("run_id", runId)
      .order("round_index", { ascending: true }),
    supabase
      .from("quiz_answers")
      .select(
        "round_id, student_uid, selected_option_id, is_correct, awarded_points",
      )
      .eq("run_id", runId),
  ]);

  const questions: ExportQuestionInfo[] = version.orderedQuestionIds
    .map((qId, idx) => {
      const q = version.questionsById.get(qId);
      if (!q) return null;
      return {
        id: q.id,
        order: idx,
        prompt: q.prompt,
        correctOptionId: q.correctOptionId,
        points: q.points ?? settings.defaultPoints,
      };
    })
    .filter((q): q is ExportQuestionInfo => q !== null);

  const students: ExportStudentInfo[] = (studentsRes.data ?? []).map((s) => ({
    uid: s.uid as string,
    publicStudentId: s.public_student_id as string,
    displayName: s.display_name as string,
    teamNumber: s.team_number as number,
    status: s.status as "active" | "removed",
  }));

  const roundIndexById = new Map<string, number>();
  for (const r of roundsRes.data ?? []) {
    roundIndexById.set(r.id as string, r.round_index as number);
  }

  const answers: ExportAnswerInfo[] = [];
  for (const a of answersRes.data ?? []) {
    const roundIndex = roundIndexById.get(a.round_id as string);
    if (roundIndex === undefined) continue;
    answers.push({
      roundIndex,
      studentUid: a.student_uid as string,
      selectedOptionId: a.selected_option_id as OptionId,
      isCorrect: a.is_correct === true,
      awardedPoints: (a.awarded_points as number) ?? 0,
    });
  }

  return buildRunExportWorkbook({
    quizTitle: quizData.title,
    runId,
    versionId,
    rankingMode: settings.rankingMode,
    teamNames: settings.teamNames,
    startedAt: runData.started_at
      ? serializeTimestamp(runData.started_at)
      : null,
    endedAt: runData.ended_at ? serializeTimestamp(runData.ended_at) : null,
    students,
    questions,
    answers,
  });
}
