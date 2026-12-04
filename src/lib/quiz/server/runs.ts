import "server-only";
import { nanoid } from "nanoid";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  TEAM_NUMBERS,
  buildDefaultTeamNames,
  quizSettingsSchema,
  type ControlAction,
  type LeaderboardMode,
  type OptionId,
  type RunState,
} from "@/lib/quiz/schemas";
import { validateRunTransition } from "@/lib/quiz/state-machine";
import { AppError } from "@/lib/quiz/server/http";
import { publishLeaderboardSnapshot } from "@/lib/quiz/server/leaderboard";
import {
  requireOwnedQuiz,
  serializeTimestamp,
} from "@/lib/quiz/server/quizzes";
import { buildSelfPacedRoundId } from "@/lib/quiz/server/self-paced";
import { getCachedPublishedVersion } from "@/lib/quiz/server/version-cache";

export async function controlQuizRun(
  quizId: string,
  runId: string,
  ownerUid: string,
  input: {
    action: ControlAction;
    expectedRevision: number;
    requestId: string;
    mode?: LeaderboardMode;
  },
): Promise<{
  revision: number;
  state: RunState;
  leaderboardMode: LeaderboardMode;
  publicationStale?: boolean;
}> {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  // Idempotency check
  const { data: existingReq } = await supabase
    .from("quiz_control_requests")
    .select("*")
    .eq("run_id", runId)
    .eq("request_id", input.requestId)
    .maybeSingle();

  if (existingReq) {
    return {
      revision: existingReq.revision as number,
      state: existingReq.state as RunState,
      leaderboardMode: existingReq.leaderboard_mode as LeaderboardMode,
    };
  }

  const { data: runRow, error: rErr } = await supabase
    .from("quiz_runs")
    .select("*")
    .eq("id", runId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (rErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load quiz run");
  }
  if (!runRow) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const currentState = runRow.state as RunState;
  const currentRevision = (runRow.revision as number) ?? 0;
  const questionIndex = (runRow.question_index as number) ?? -1;
  const questionCount = (runRow.question_count as number) ?? 0;
  const versionId = runRow.version_id as string;
  const currentLeaderboardMode =
    (runRow.leaderboard_mode as LeaderboardMode) ?? "hidden";
  const settings = quizSettingsSchema.parse(
    runRow.settings_snapshot ?? quizData.settings ?? {},
  );
  const isSelfPaced = settings.pacingMode === "self_paced";

  if (
    isSelfPaced &&
    (input.action === "closeQuestion" || input.action === "nextQuestion")
  ) {
    throw new AppError(
      "CONFLICT",
      "Self-paced quizzes advance automatically per student.",
    );
  }

  let enrolledCount = 0;
  if (input.action === "start") {
    const { count } = await supabase
      .from("quiz_run_students")
      .select("uid", { count: "exact", head: true })
      .eq("run_id", runId)
      .eq("status", "active");
    enrolledCount = count ?? 0;
  }

  const check = validateRunTransition({
    currentState,
    action: input.action,
    currentRevision,
    expectedRevision: input.expectedRevision,
    questionIndex,
    questionCount,
    enrolledCount,
    mode: input.mode,
  });

  if (!check.ok || !check.nextState) {
    throw new AppError(
      check.errorCode ?? "CONFLICT",
      check.errorMessage ?? "Invalid run transition",
    );
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nextRevision = currentRevision + 1;
  const targetIndex = check.nextQuestionIndex ?? questionIndex;
  let nextLeaderboardMode = currentLeaderboardMode;
  let nextActiveRoundId = (runRow.active_round_id as string | null) ?? null;
  let nextOpensAt = (runRow.opens_at as string | null) ?? null;
  let nextClosesAt = (runRow.closes_at as string | null) ?? null;
  let shouldPublishBoard = false;
  let reconcile = false;

  const runUpdates: Record<string, unknown> = {
    state: check.nextState,
    revision: nextRevision,
    question_index: targetIndex,
  };

  let orderedIds: string[] = [];

  if (input.action === "start" && isSelfPaced) {
    const version = await getCachedPublishedVersion(quizId, versionId);
    orderedIds = version.orderedQuestionIds;
    runUpdates.roster_locked = true;
    runUpdates.started_at = nowIso;
    runUpdates.active_round_id = null;
    runUpdates.opens_at = null;
    runUpdates.closes_at = null;
    nextActiveRoundId = null;
    nextOpensAt = null;
    nextClosesAt = null;

    if (runRow.active_token_hash) {
      await supabase
        .from("quiz_join_tokens")
        .update({ revoked_at: nowIso })
        .eq("token_hash", runRow.active_token_hash as string);
    }

    if (orderedIds.length > 0) {
      const roundRows = orderedIds.map((qId, idx) => ({
        run_id: runId,
        id: buildSelfPacedRoundId(qId),
        quiz_id: quizId,
        question_id: qId,
        round_index: idx,
        opened_at: nowIso,
        status: "open",
      }));
      await supabase
        .from("quiz_rounds")
        .upsert(roundRows, { onConflict: "run_id,id" });
    }
  } else if (input.action === "start" || input.action === "nextQuestion") {
    const version = await getCachedPublishedVersion(quizId, versionId);
    const qId = version.orderedQuestionIds[targetIndex];
    const qData = qId ? version.questionsById.get(qId) : null;
    if (!qId || !qData) {
      throw new AppError("NOT_FOUND", "Question not found in published version");
    }

    const durationSec = qData.durationSec ?? settings.defaultDurationSec;
    const opensAtIso = nowIso;
    const closesAtIso = new Date(nowMs + durationSec * 1000).toISOString();
    const newRoundId = nanoid(16);

    const { error: rInsErr } = await supabase.from("quiz_rounds").insert({
      run_id: runId,
      id: newRoundId,
      quiz_id: quizId,
      question_id: qId,
      round_index: targetIndex,
      opened_at: opensAtIso,
      scheduled_closes_at: closesAtIso,
      effective_closed_at: null,
      status: "open",
    });
    if (rInsErr) {
      throw new AppError("SERVICE_UNAVAILABLE", "Could not open question round");
    }

    if (input.action === "start") {
      runUpdates.roster_locked = true;
      runUpdates.started_at = nowIso;
      if (runRow.active_token_hash) {
        await supabase
          .from("quiz_join_tokens")
          .update({ revoked_at: nowIso })
          .eq("token_hash", runRow.active_token_hash as string);
      }
    }

    nextActiveRoundId = newRoundId;
    nextOpensAt = opensAtIso;
    nextClosesAt = closesAtIso;
    runUpdates.active_round_id = newRoundId;
    runUpdates.opens_at = opensAtIso;
    runUpdates.closes_at = closesAtIso;

    await supabase.from("quiz_current_questions").upsert({
      run_id: runId,
      round_id: newRoundId,
      prompt: qData.prompt,
      options: qData.options,
      question_index: targetIndex,
      points: qData.points ?? settings.defaultPoints,
      opens_at: opensAtIso,
      closes_at: closesAtIso,
      revision: nextRevision,
    });
  } else if (input.action === "closeQuestion") {
    if (nextActiveRoundId) {
      const { data: activeRound } = await supabase
        .from("quiz_rounds")
        .select("scheduled_closes_at")
        .eq("run_id", runId)
        .eq("id", nextActiveRoundId)
        .maybeSingle();

      const scheduledMs = activeRound?.scheduled_closes_at
        ? Date.parse(activeRound.scheduled_closes_at as string)
        : nowMs;
      const effectiveIso = new Date(Math.min(nowMs, scheduledMs)).toISOString();
      await supabase
        .from("quiz_rounds")
        .update({ status: "closed", effective_closed_at: effectiveIso })
        .eq("run_id", runId)
        .eq("id", nextActiveRoundId);
    }

    await supabase.from("quiz_current_questions").delete().eq("run_id", runId);
    nextOpensAt = null;
    nextClosesAt = null;
    runUpdates.opens_at = null;
    runUpdates.closes_at = null;
    if (currentLeaderboardMode === "live") {
      shouldPublishBoard = true;
    }
  } else if (input.action === "end") {
    if (nextActiveRoundId) {
      const { data: activeRound } = await supabase
        .from("quiz_rounds")
        .select("status, scheduled_closes_at")
        .eq("run_id", runId)
        .eq("id", nextActiveRoundId)
        .maybeSingle();
      if (activeRound && activeRound.status === "open") {
        const scheduledMs = activeRound.scheduled_closes_at
          ? Date.parse(activeRound.scheduled_closes_at as string)
          : nowMs;
        const effectiveIso = new Date(
          Math.min(nowMs, scheduledMs),
        ).toISOString();
        await supabase
          .from("quiz_rounds")
          .update({ status: "closed", effective_closed_at: effectiveIso })
          .eq("run_id", runId)
          .eq("id", nextActiveRoundId);
      }
    }
    if (runRow.active_token_hash) {
      await supabase
        .from("quiz_join_tokens")
        .update({ revoked_at: nowIso })
        .eq("token_hash", runRow.active_token_hash as string);
    }
    await supabase.from("quiz_current_questions").delete().eq("run_id", runId);
    nextOpensAt = null;
    nextClosesAt = null;
    runUpdates.roster_locked = true;
    runUpdates.ended_at = nowIso;
    runUpdates.opens_at = null;
    runUpdates.closes_at = null;
    reconcile = true;
    if (currentLeaderboardMode !== "hidden") {
      shouldPublishBoard = true;
    }
  } else if (input.action === "cancel") {
    if (runRow.active_token_hash) {
      await supabase
        .from("quiz_join_tokens")
        .update({ revoked_at: nowIso })
        .eq("token_hash", runRow.active_token_hash as string);
    }
    await supabase.from("quiz_current_questions").delete().eq("run_id", runId);
    runUpdates.roster_locked = true;
  } else if (input.action === "setLeaderboardMode" && input.mode) {
    nextLeaderboardMode = input.mode;
    runUpdates.leaderboard_mode = input.mode;
    shouldPublishBoard = true;
    reconcile = currentState === "ended" && input.mode !== "hidden";
  }

  // Optimistic concurrency update on quiz_runs
  const { data: updatedRun, error: uErr } = await supabase
    .from("quiz_runs")
    .update(runUpdates)
    .eq("id", runId)
    .eq("revision", input.expectedRevision)
    .select("id")
    .maybeSingle();

  if (uErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not update quiz run");
  }
  if (!updatedRun) {
    throw new AppError(
      "CONFLICT",
      "Run state changed elsewhere. Refresh and try again.",
    );
  }

  await Promise.all([
    supabase.from("quiz_views").upsert({
      run_id: runId,
      quiz_id: quizId,
      title: quizData.title,
      state: check.nextState,
      revision: nextRevision,
      question_index: targetIndex,
      question_count: questionCount,
      opens_at: nextOpensAt,
      closes_at: nextClosesAt,
      active_round_id: nextActiveRoundId,
      leaderboard_mode: nextLeaderboardMode,
      ranking_mode: settings.rankingMode,
      show_correctness: settings.showCorrectness,
      pacing_mode: settings.pacingMode,
      scoring_mode: settings.scoringMode,
      team_names: buildDefaultTeamNames(settings.teamNames),
    }),
    supabase.from("quiz_control_requests").upsert({
      run_id: runId,
      request_id: input.requestId,
      action: input.action,
      revision: nextRevision,
      state: check.nextState,
      leaderboard_mode: nextLeaderboardMode,
      created_at: nowIso,
    }),
    supabase.from("quiz_audit_logs").insert({
      run_id: runId,
      actor_uid: ownerUid,
      action: input.action,
      revision: nextRevision,
      metadata: {
        questionIndex: targetIndex,
        ...(input.mode ? { leaderboardMode: input.mode } : {}),
      },
      created_at: nowIso,
    }),
  ]);

  let publicationStale = false;
  if (shouldPublishBoard) {
    const pub = await publishLeaderboardSnapshot({
      quizId,
      runId,
      expectedRevision: nextRevision,
      expectedMode: nextLeaderboardMode,
      reconcile,
    });
    publicationStale = pub.stale;
  }

  return {
    revision: nextRevision,
    state: check.nextState,
    leaderboardMode: nextLeaderboardMode,
    ...(publicationStale ? { publicationStale } : {}),
  };
}

export async function getHostRunDetails(
  quizId: string,
  runId: string,
  ownerUid: string,
) {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const { data: run, error: rErr } = await supabase
    .from("quiz_runs")
    .select("*")
    .eq("id", runId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (rErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load quiz run");
  }
  if (!run) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const versionId = run.version_id as string;
  const settings = quizSettingsSchema.parse(
    run.settings_snapshot ?? quizData.settings ?? {},
  );
  const qIndex = (run.question_index as number) ?? -1;

  let activeQuestion: {
    prompt: string;
    options: Array<{ id: OptionId; text: string }>;
    durationSec: number;
    points: number;
  } | null = null;

  if (settings.pacingMode === "host_paced" && qIndex >= 0) {
    const version = await getCachedPublishedVersion(quizId, versionId);
    const qId = version.orderedQuestionIds[qIndex];
    const qd = qId ? version.questionsById.get(qId) : null;
    if (qd) {
      activeQuestion = {
        prompt: qd.prompt,
        options: qd.options,
        durationSec: qd.durationSec ?? settings.defaultDurationSec,
        points: qd.points ?? settings.defaultPoints,
      };
    }
  }

  const [ansRes, stuCountRes] = await Promise.all([
    run.active_round_id
      ? supabase
          .from("quiz_answers")
          .select("student_uid", { count: "exact", head: true })
          .eq("run_id", runId)
          .eq("round_id", run.active_round_id as string)
      : Promise.resolve({ count: 0 }),
    supabase
      .from("quiz_run_students")
      .select("uid", { count: "exact", head: true })
      .eq("run_id", runId)
      .eq("status", "active"),
  ]);

  return {
    quizTitle: quizData.title,
    run: {
      id: run.id as string,
      quizId,
      versionId,
      state: run.state as RunState,
      revision: (run.revision as number) ?? 0,
      questionIndex: qIndex,
      questionCount: (run.question_count as number) ?? 0,
      activeRoundId: (run.active_round_id as string | null) ?? null,
      opensAtMs: run.opens_at ? Date.parse(run.opens_at as string) : null,
      closesAtMs: run.closes_at ? Date.parse(run.closes_at as string) : null,
      rosterLocked: Boolean(run.roster_locked),
      enrolledCount: stuCountRes.count ?? 0,
      leaderboardMode: (run.leaderboard_mode as LeaderboardMode) ?? "hidden",
      adminJoinUrl: (run.admin_join_url as string) || "",
      createdAt: serializeTimestamp(run.created_at),
      teamNames: buildDefaultTeamNames(settings.teamNames),
      rankingMode: settings.rankingMode,
      pacingMode: settings.pacingMode,
      scoringMode: settings.scoringMode,
    },
    activeQuestion,
    submissionCount: ansRes.count ?? 0,
  };
}

export async function getHostRunSnapshot(
  quizId: string,
  runId: string,
  ownerUid: string,
) {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const [{ data: run, error: rErr }, { data: studentRows, error: sErr }] =
    await Promise.all([
      supabase
        .from("quiz_runs")
        .select("*")
        .eq("id", runId)
        .eq("quiz_id", quizId)
        .maybeSingle(),
      supabase
        .from("quiz_run_students")
        .select(
          "uid, display_name, team_number, status, public_student_id, joined_at, current_step_index, completed_at",
        )
        .eq("run_id", runId)
        .order("joined_at", { ascending: true }),
    ]);

  if (rErr || sErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load quiz run");
  }
  if (!run) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const versionId = run.version_id as string;
  const settings = quizSettingsSchema.parse(
    run.settings_snapshot ?? quizData.settings ?? {},
  );
  const qIndex = (run.question_index as number) ?? -1;

  let activeQuestion: {
    prompt: string;
    options: Array<{ id: OptionId; text: string }>;
    durationSec: number;
    points: number;
  } | null = null;

  const [version, ansRes] = await Promise.all([
    settings.pacingMode === "host_paced" && qIndex >= 0
      ? getCachedPublishedVersion(quizId, versionId)
      : Promise.resolve(null),
    run.active_round_id
      ? supabase
          .from("quiz_answers")
          .select("student_uid", { count: "exact", head: true })
          .eq("run_id", runId)
          .eq("round_id", run.active_round_id as string)
      : Promise.resolve({ count: 0 }),
  ]);

  if (version) {
    const qId = version.orderedQuestionIds[qIndex];
    const qd = qId ? version.questionsById.get(qId) : null;
    if (qd) {
      activeQuestion = {
        prompt: qd.prompt,
        options: qd.options,
        durationSec: qd.durationSec ?? settings.defaultDurationSec,
        points: qd.points ?? settings.defaultPoints,
      };
    }
  }

  const teamCounts: Record<string, number> = {};
  for (const num of TEAM_NUMBERS) {
    teamCounts[String(num)] = 0;
  }

  let enrolledCount = 0;
  const students = (studentRows ?? []).map((s) => {
    if (s.status === "active") {
      enrolledCount += 1;
      const key = String(s.team_number);
      teamCounts[key] = (teamCounts[key] ?? 0) + 1;
    }
    return {
      uid: s.uid as string,
      displayName: s.display_name as string,
      teamNumber: s.team_number as number,
      status: s.status as "active" | "removed",
      publicStudentId: s.public_student_id as string,
      joinedAt: serializeTimestamp(s.joined_at),
      currentStepIndex:
        typeof s.current_step_index === "number" ? s.current_step_index : 0,
      completed: Boolean(s.completed_at),
    };
  });

  return {
    quizTitle: quizData.title,
    run: {
      id: run.id as string,
      quizId,
      versionId,
      state: run.state as RunState,
      revision: (run.revision as number) ?? 0,
      questionIndex: qIndex,
      questionCount: (run.question_count as number) ?? 0,
      activeRoundId: (run.active_round_id as string | null) ?? null,
      opensAtMs: run.opens_at ? Date.parse(run.opens_at as string) : null,
      closesAtMs: run.closes_at ? Date.parse(run.closes_at as string) : null,
      rosterLocked: Boolean(run.roster_locked),
      enrolledCount,
      leaderboardMode: (run.leaderboard_mode as LeaderboardMode) ?? "hidden",
      adminJoinUrl: (run.admin_join_url as string) || "",
      createdAt: serializeTimestamp(run.created_at),
      teamNames: buildDefaultTeamNames(settings.teamNames),
      rankingMode: settings.rankingMode,
      pacingMode: settings.pacingMode,
      scoringMode: settings.scoringMode,
    },
    activeQuestion,
    submissionCount: ansRes.count ?? 0,
    students,
    teamCounts,
  };
}
