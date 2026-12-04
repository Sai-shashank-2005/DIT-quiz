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

const MIN_LIVE_REFRESH_FALLBACK_MS = 2500;
const lastRefreshAtByRun = new Map<string, number>();
const inFlightRefreshByRun = new Map<string, Promise<void>>();

export async function publishLeaderboardSnapshot(options: {
  quizId: string;
  runId: string;
  expectedRevision: number;
  expectedMode: LeaderboardMode;
  reconcile?: boolean;
  prefetchedRun?: {
    revision: number;
    leaderboard_mode: string;
    publication_revision: number;
    settings_snapshot: unknown;
  };
}): Promise<{ published: boolean; stale: boolean }> {
  const { quizId, runId, expectedRevision, expectedMode, reconcile, prefetchedRun } =
    options;
  const supabase = getSupabaseAdmin();

  if (reconcile && expectedMode !== "hidden") {
    await reconcileStudentStatsFromAnswers(quizId, runId);
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    let runCheck = attempt === 0 ? prefetchedRun ?? null : null;
    if (!runCheck) {
      const { data } = await supabase
        .from("quiz_runs")
        .select("revision, leaderboard_mode, publication_revision, settings_snapshot")
        .eq("id", runId)
        .eq("quiz_id", quizId)
        .maybeSingle();
      runCheck = data;
    }

    if (
      !runCheck ||
      runCheck.revision !== expectedRevision ||
      runCheck.leaderboard_mode !== expectedMode
    ) {
      return { published: false, stale: true };
    }

    const currentPubRev = (runCheck.publication_revision as number) ?? 0;
    const nextPubRev = currentPubRev + 1;
    const now = new Date().toISOString();
    const settings = quizSettingsSchema.parse(runCheck.settings_snapshot ?? {});

    if (expectedMode === "hidden") {
      const { data: updatedRun } = await supabase
        .from("quiz_runs")
        .update({ publication_revision: nextPubRev })
        .eq("id", runId)
        .eq("revision", expectedRevision)
        .eq("leaderboard_mode", "hidden")
        .eq("publication_revision", currentPubRev)
        .select("id")
        .maybeSingle();

      if (!updatedRun) {
        continue;
      }

      const { data: quizRow } = await supabase
        .from("quizzes")
        .select("title")
        .eq("id", quizId)
        .maybeSingle();

      await supabase.from("quiz_public_boards").upsert({
        run_id: runId,
        quiz_id: quizId,
        title: (quizRow?.title as string) ?? "Live Quiz",
        mode: "hidden",
        ranking_mode: settings.rankingMode,
        published_revision: nextPubRev,
        updated_at: now,
        individuals: [],
        teams: [],
      });

      return { published: true, stale: false };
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

    const individuals = rankIndividuals(rosterStats, settings.teamNames);
    const teams = rankTeams(
      rosterStats,
      settings.rankingMode,
      settings.teamNames,
    );

    // CAS on revision, leaderboard_mode, and publication_revision prevents concurrent stale overwrites
    const { data: updatedRun } = await supabase
      .from("quiz_runs")
      .update({ publication_revision: nextPubRev })
      .eq("id", runId)
      .eq("revision", expectedRevision)
      .eq("leaderboard_mode", expectedMode)
      .eq("publication_revision", currentPubRev)
      .select("id")
      .maybeSingle();

    if (!updatedRun) {
      continue;
    }

    await supabase.from("quiz_public_boards").upsert({
      run_id: runId,
      quiz_id: quizId,
      title: (quizRow?.title as string) ?? "Live Quiz",
      mode: expectedMode,
      ranking_mode: settings.rankingMode,
      published_revision: nextPubRev,
      updated_at: now,
      individuals,
      teams,
    });

    return { published: true, stale: false };
  }

  return { published: false, stale: true };
}

/**
 * Refresh the public leaderboard projection after student joins, answers, or roster edits
 * whenever the host has the board visible.
 *
 * When `minIntervalMs` is set, refreshes are throttled both per-instance and against
 * `quiz_public_boards.updated_at` so concurrent answer bursts don't hammer Postgres.
 */
export async function refreshLiveLeaderboardIfVisible(
  quizId: string,
  runId: string,
  options?: { includeFinal?: boolean; minIntervalMs?: number },
): Promise<void> {
  const minIntervalMs = options?.minIntervalMs ?? 0;
  if (minIntervalMs > 0) {
    const existingInFlight = inFlightRefreshByRun.get(runId);
    if (existingInFlight) {
      return;
    }
    const lastMs = lastRefreshAtByRun.get(runId) ?? 0;
    if (Date.now() - lastMs < minIntervalMs) {
      return;
    }
  }

  const runTask = (async () => {
    try {
      const supabase = getSupabaseAdmin();
      const [{ data: runRow }, boardRes] = await Promise.all([
        supabase
          .from("quiz_runs")
          .select("revision, leaderboard_mode, publication_revision, settings_snapshot")
          .eq("id", runId)
          .eq("quiz_id", quizId)
          .maybeSingle(),
        minIntervalMs > 0
          ? supabase
              .from("quiz_public_boards")
              .select("updated_at, mode")
              .eq("run_id", runId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (!runRow) return;
      const mode = runRow.leaderboard_mode as LeaderboardMode;
      const shouldRefresh =
        mode === "live" || (Boolean(options?.includeFinal) && mode === "final");
      if (!shouldRefresh) return;

      if (minIntervalMs > 0 && boardRes.data?.updated_at && boardRes.data.mode === mode) {
        const updatedMs = Date.parse(boardRes.data.updated_at as string);
        if (!Number.isNaN(updatedMs) && Date.now() - updatedMs < minIntervalMs) {
          lastRefreshAtByRun.set(runId, updatedMs);
          return;
        }
      }

      lastRefreshAtByRun.set(runId, Date.now());
      await publishLeaderboardSnapshot({
        quizId,
        runId,
        expectedRevision: (runRow.revision as number) ?? 0,
        expectedMode: mode,
        reconcile: false,
        prefetchedRun: runRow,
      });
      lastRefreshAtByRun.set(runId, Date.now());
    } catch (err) {
      console.warn("[Leaderboard] Live snapshot refresh failed:", err);
    }
  })();

  if (minIntervalMs > 0) {
    inFlightRefreshByRun.set(runId, runTask);
    try {
      await runTask;
    } finally {
      if (inFlightRefreshByRun.get(runId) === runTask) {
        inFlightRefreshByRun.delete(runId);
      }
    }
  } else {
    await runTask;
  }
}

export { MIN_LIVE_REFRESH_FALLBACK_MS };
