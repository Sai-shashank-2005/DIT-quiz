import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  rankIndividuals,
  rankTeams,
  type RosterStudentStat,
} from "@/lib/quiz/ranking";
import { quizSettingsSchema, type LeaderboardMode } from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";

export async function reconcileStudentStatsFromAnswers(
  _quizId: string,
  runId: string,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.rpc("rpc_reconcile_student_stats", {
    p_run_id: runId,
  });
  if (error) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Could not reconcile student statistics",
    );
  }
}

export async function publishLeaderboardSnapshot(options: {
  quizId: string;
  runId: string;
  expectedRevision: number;
  expectedMode: LeaderboardMode;
  reconcile?: boolean;
}): Promise<{ published: boolean; stale: boolean }> {
  const { quizId, runId, expectedRevision, expectedMode, reconcile } = options;
  const supabase = getSupabaseAdmin();

  const { data: runCheck } = await supabase
    .from("quiz_runs")
    .select("revision, leaderboard_mode, publication_revision, settings_snapshot")
    .eq("id", runId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (
    !runCheck ||
    runCheck.revision !== expectedRevision ||
    runCheck.leaderboard_mode !== expectedMode
  ) {
    return { published: false, stale: true };
  }

  const now = new Date().toISOString();
  const nextPubRev = ((runCheck.publication_revision as number) ?? 0) + 1;

  if (expectedMode === "hidden") {
    const { data: updatedRun } = await supabase
      .from("quiz_runs")
      .update({ publication_revision: nextPubRev })
      .eq("id", runId)
      .eq("revision", expectedRevision)
      .eq("leaderboard_mode", "hidden")
      .select("id")
      .maybeSingle();

    if (!updatedRun) {
      return { published: false, stale: true };
    }

    await supabase
      .from("quiz_public_boards")
      .update({
        mode: "hidden",
        published_revision: nextPubRev,
        updated_at: now,
        individuals: [],
        teams: [],
      })
      .eq("run_id", runId);

    return { published: true, stale: false };
  }

  if (reconcile) {
    await reconcileStudentStatsFromAnswers(quizId, runId);
  }

  const [{ data: quizRow }, { data: studentRows, error: sErr }] =
    await Promise.all([
      supabase.from("quizzes").select("title").eq("id", quizId).maybeSingle(),
      supabase
        .from("quiz_run_students")
        .select(
          "public_student_id, display_name, team_number, status, total_points, correct_count, answered_count",
        )
        .eq("run_id", runId)
        .eq("status", "active"),
    ]);

  if (sErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not build leaderboard");
  }

  const rosterStats: RosterStudentStat[] = (studentRows ?? []).map((s) => ({
    publicStudentId: s.public_student_id as string,
    displayName: s.display_name as string,
    teamNumber: s.team_number as number,
    totalPoints: (s.total_points as number) ?? 0,
    correctCount: (s.correct_count as number) ?? 0,
    answeredCount: (s.answered_count as number) ?? 0,
  }));

  const settings = quizSettingsSchema.parse(runCheck.settings_snapshot ?? {});
  const individuals = rankIndividuals(rosterStats, settings.teamNames);
  const teams = rankTeams(
    rosterStats,
    settings.rankingMode,
    settings.teamNames,
  );

  // Verify revision/mode didn't change while reading students
  const { data: updatedRun } = await supabase
    .from("quiz_runs")
    .update({ publication_revision: nextPubRev })
    .eq("id", runId)
    .eq("revision", expectedRevision)
    .eq("leaderboard_mode", expectedMode)
    .select("id")
    .maybeSingle();

  if (!updatedRun) {
    return { published: false, stale: true };
  }

  await supabase
    .from("quiz_public_boards")
    .update({
      title: (quizRow?.title as string) ?? "Live Quiz",
      mode: expectedMode,
      ranking_mode: settings.rankingMode,
      published_revision: nextPubRev,
      updated_at: now,
      individuals,
      teams,
    })
    .eq("run_id", runId);

  return { published: true, stale: false };
}
