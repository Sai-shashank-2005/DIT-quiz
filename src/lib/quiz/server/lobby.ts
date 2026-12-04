import "server-only";
import { nanoid } from "nanoid";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  TEAM_NUMBERS,
  buildDefaultTeamNames,
  quizSettingsSchema,
  type ApiErrorCode,
  type OptionId,
  type QuizSettings,
} from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";
import { refreshLiveLeaderboardIfVisible } from "@/lib/quiz/server/leaderboard";
import {
  requireOwnedQuiz,
  serializeTimestamp,
} from "@/lib/quiz/server/quizzes";
import {
  buildJoinUrl,
  generateJoinToken,
  hashJoinToken,
} from "@/lib/quiz/server/tokens";
import { getOrAdvanceSelfPacedQuestion } from "@/lib/quiz/server/self-paced";

export const MAX_STUDENTS_PER_RUN = 500;
const LOBBY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function createQuizRun(
  quizId: string,
  ownerUid: string,
  versionId: string,
  originFallback?: string,
): Promise<{ runId: string; joinUrl: string }> {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const { data: versionRow, error: vErr } = await supabase
    .from("quiz_versions")
    .select("question_count")
    .eq("id", versionId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (vErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not read quiz version");
  }
  if (!versionRow) {
    throw new AppError("NOT_FOUND", "Published quiz version not found");
  }
  const questionCount = (versionRow.question_count as number) ?? 0;
  if (questionCount <= 0) {
    throw new AppError("VALIDATION_ERROR", "Published version has no questions");
  }

  const settings = quizSettingsSchema.parse(quizData.settings ?? {});
  const token = generateJoinToken();
  const tokenHash = hashJoinToken(token);
  const joinUrl = buildJoinUrl(token, originFallback);
  const runId = nanoid(16);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + LOBBY_TOKEN_TTL_MS).toISOString();

  const { error: runErr } = await supabase.from("quiz_runs").insert({
    id: runId,
    quiz_id: quizId,
    version_id: versionId,
    state: "lobby",
    revision: 0,
    question_index: -1,
    question_count: questionCount,
    active_round_id: null,
    opens_at: null,
    closes_at: null,
    started_at: null,
    ended_at: null,
    roster_locked: false,
    settings_snapshot: settings,
    leaderboard_mode: "hidden",
    publication_revision: 0,
    active_token_hash: tokenHash,
    admin_join_url: joinUrl,
    created_by: ownerUid,
    created_at: now,
  });

  if (runErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not create quiz run");
  }

  const teamNames = buildDefaultTeamNames(settings.teamNames);
  const [tokRes, viewRes, boardRes, auditRes] = await Promise.all([
    supabase.from("quiz_join_tokens").insert({
      token_hash: tokenHash,
      quiz_id: quizId,
      run_id: runId,
      expires_at: expiresAt,
      revoked_at: null,
      created_at: now,
    }),
    supabase.from("quiz_views").insert({
      run_id: runId,
      quiz_id: quizId,
      title: quizData.title,
      state: "lobby",
      revision: 0,
      question_index: -1,
      question_count: questionCount,
      opens_at: null,
      closes_at: null,
      active_round_id: null,
      leaderboard_mode: "hidden",
      ranking_mode: settings.rankingMode,
      show_correctness: settings.showCorrectness,
      pacing_mode: settings.pacingMode,
      scoring_mode: settings.scoringMode,
      team_names: teamNames,
    }),
    supabase.from("quiz_public_boards").insert({
      run_id: runId,
      quiz_id: quizId,
      title: quizData.title,
      mode: "hidden",
      ranking_mode: settings.rankingMode,
      published_revision: 0,
      updated_at: now,
      individuals: [],
      teams: [],
    }),
    supabase.from("quiz_audit_logs").insert({
      run_id: runId,
      actor_uid: ownerUid,
      action: "createRun",
      revision: 0,
      metadata: { versionId },
      created_at: now,
    }),
  ]);

  if (tokRes.error || viewRes.error || boardRes.error || auditRes.error) {
    await supabase.from("quiz_runs").delete().eq("id", runId);
    throw new AppError("SERVICE_UNAVAILABLE", "Could not initialize quiz lobby");
  }

  return { runId, joinUrl };
}

export async function rotateRunJoinToken(
  quizId: string,
  runId: string,
  ownerUid: string,
  originFallback?: string,
): Promise<{ joinUrl: string }> {
  await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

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
  if (runRow.state !== "lobby") {
    throw new AppError(
      "QUIZ_CLOSED",
      "Join token can only be rotated while in lobby",
    );
  }

  const nextToken = generateJoinToken();
  const nextHash = hashJoinToken(nextToken);
  const joinUrl = buildJoinUrl(nextToken, originFallback);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + LOBBY_TOKEN_TTL_MS).toISOString();
  const prevHash = (runRow.active_token_hash as string | null) ?? null;

  if (prevHash) {
    await supabase
      .from("quiz_join_tokens")
      .update({ revoked_at: now })
      .eq("token_hash", prevHash);
  }

  const { error: insErr } = await supabase.from("quiz_join_tokens").insert({
    token_hash: nextHash,
    quiz_id: quizId,
    run_id: runId,
    expires_at: expiresAt,
    revoked_at: null,
    created_at: now,
  });
  if (insErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not rotate join token");
  }

  const nextRev = ((runRow.revision as number) ?? 0) + 1;
  await Promise.all([
    supabase
      .from("quiz_runs")
      .update({
        active_token_hash: nextHash,
        admin_join_url: joinUrl,
        revision: nextRev,
      })
      .eq("id", runId),
    supabase.from("quiz_audit_logs").insert({
      run_id: runId,
      actor_uid: ownerUid,
      action: "rotateToken",
      revision: nextRev,
      metadata: {},
      created_at: now,
    }),
  ]);

  return { joinUrl };
}

export interface JoinTokenMetadata {
  valid: boolean;
  reason?: string;
  quizId?: string;
  runId?: string;
  quizTitle?: string;
  teamNames?: Record<string, string>;
  defaultDurationSec?: number;
  defaultPoints?: number;
  rankingMode?: QuizSettings["rankingMode"];
  pacingMode?: QuizSettings["pacingMode"];
  scoringMode?: QuizSettings["scoringMode"];
}

export async function getJoinMetadataByToken(
  token: string,
): Promise<JoinTokenMetadata> {
  if (!token || token.length < 16 || token.length > 256) {
    return { valid: false, reason: "Invalid QR join link." };
  }

  const supabase = getSupabaseAdmin();
  const tokenHash = hashJoinToken(token);
  const { data: tokenRow, error: tErr } = await supabase
    .from("quiz_join_tokens")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (tErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Database temporarily unavailable");
  }
  if (!tokenRow) {
    return { valid: false, reason: "This join link is invalid." };
  }
  if (tokenRow.revoked_at) {
    return { valid: false, reason: "This join link has been revoked." };
  }
  if (new Date(tokenRow.expires_at as string).getTime() < Date.now()) {
    return { valid: false, reason: "This join link has expired." };
  }

  const quizId = tokenRow.quiz_id as string;
  const runId = tokenRow.run_id as string;

  const [{ data: quizRow }, { data: runRow }] = await Promise.all([
    supabase.from("quizzes").select("title, settings").eq("id", quizId).maybeSingle(),
    supabase
      .from("quiz_runs")
      .select("state, roster_locked, settings_snapshot")
      .eq("id", runId)
      .eq("quiz_id", quizId)
      .maybeSingle(),
  ]);

  if (!quizRow || !runRow) {
    return { valid: false, reason: "Quiz session not found." };
  }

  if (runRow.state !== "lobby" || runRow.roster_locked === true) {
    return {
      valid: false,
      reason: "Lobby is closed. The quiz has already started or ended.",
    };
  }

  const settings = quizSettingsSchema.parse(
    runRow.settings_snapshot ?? quizRow.settings ?? {},
  );

  return {
    valid: true,
    quizId,
    runId,
    quizTitle: quizRow.title as string,
    teamNames: buildDefaultTeamNames(settings.teamNames),
    defaultDurationSec: settings.defaultDurationSec,
    defaultPoints: settings.defaultPoints,
    rankingMode: settings.rankingMode,
    pacingMode: settings.pacingMode,
    scoringMode: settings.scoringMode,
  };
}

export async function joinQuizWithToken(
  uid: string,
  input: {
    token: string;
    displayName: string;
    teamNumber: number;
    acknowledgedRules: true;
  },
  options?: { skipLeaderboardRefresh?: boolean },
): Promise<{ quizId: string; runId: string; publicStudentId: string }> {
  const supabase = getSupabaseAdmin();
  const tokenHash = hashJoinToken(input.token);
  const publicStudentId = nanoid(10);

  const { data, error } = await supabase.rpc("rpc_join_quiz_with_token", {
    p_token_hash: tokenHash,
    p_uid: uid,
    p_public_student_id: publicStudentId,
    p_display_name: input.displayName,
    p_team_number: input.teamNumber,
    p_max_students: MAX_STUDENTS_PER_RUN,
  });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not join quiz lobby");
  }

  const res = data as {
    ok: boolean;
    code?: ApiErrorCode;
    message?: string;
    quizId?: string;
    runId?: string;
    publicStudentId?: string;
  };

  if (!res.ok || !res.quizId || !res.runId || !res.publicStudentId) {
    throw new AppError(
      res.code ?? "CONFLICT",
      res.message ?? "Could not join quiz lobby",
    );
  }

  if (!options?.skipLeaderboardRefresh) {
    await refreshLiveLeaderboardIfVisible(res.quizId, res.runId, {
      minIntervalMs: 2500,
    });
  }

  return {
    quizId: res.quizId,
    runId: res.runId,
    publicStudentId: res.publicStudentId,
  };
}

export async function getRunRoster(
  quizId: string,
  runId: string,
  ownerUid: string,
) {
  await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const { data: runRow } = await supabase
    .from("quiz_runs")
    .select("id")
    .eq("id", runId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (!runRow) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const { data: studentRows, error } = await supabase
    .from("quiz_run_students")
    .select(
      "uid, display_name, team_number, status, public_student_id, joined_at, current_step_index, completed_at",
    )
    .eq("run_id", runId)
    .order("joined_at", { ascending: true });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load student roster");
  }

  const teamCounts: Record<string, number> = {};
  for (const num of TEAM_NUMBERS) {
    teamCounts[String(num)] = 0;
  }

  const students = (studentRows ?? []).map((s) => {
    if (s.status === "active") {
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

  return { students, teamCounts };
}

export async function patchRosterStudent(
  quizId: string,
  runId: string,
  targetUid: string,
  ownerUid: string,
  patch: {
    displayName?: string;
    teamNumber?: number;
    status?: "active" | "removed";
  },
) {
  await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const [{ data: runRow }, { data: studentRow }] = await Promise.all([
    supabase
      .from("quiz_runs")
      .select("state, revision")
      .eq("id", runId)
      .eq("quiz_id", quizId)
      .maybeSingle(),
    supabase
      .from("quiz_run_students")
      .select("public_student_id")
      .eq("run_id", runId)
      .eq("uid", targetUid)
      .maybeSingle(),
  ]);

  if (!runRow) throw new AppError("NOT_FOUND", "Run not found");
  if (!studentRow) throw new AppError("NOT_FOUND", "Student not found");
  if (runRow.state !== "lobby") {
    throw new AppError(
      "QUIZ_CLOSED",
      "Roster edits are only allowed while in lobby",
    );
  }

  const updates: Record<string, unknown> = {};
  if (patch.displayName !== undefined) updates.display_name = patch.displayName;
  if (patch.teamNumber !== undefined) {
    updates.team_number = patch.teamNumber;
    updates.stats_updated_at = new Date().toISOString();
  }
  if (patch.status !== undefined) updates.status = patch.status;

  const { error } = await supabase
    .from("quiz_run_students")
    .update(updates)
    .eq("run_id", runId)
    .eq("uid", targetUid);

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not update student");
  }

  await refreshLiveLeaderboardIfVisible(quizId, runId, { includeFinal: true });

  await supabase.from("quiz_audit_logs").insert({
    run_id: runId,
    actor_uid: ownerUid,
    action: "updateRosterStudent",
    revision: (runRow.revision as number) ?? 0,
    metadata: {
      publicStudentId: studentRow.public_student_id,
      teamNumber: patch.teamNumber ?? null,
      status: patch.status ?? null,
    },
    created_at: new Date().toISOString(),
  });

  return { ok: true };
}

export async function getStudentMe(quizId: string, runId: string, uid: string) {
  const supabase = getSupabaseAdmin();

  const [{ data: student }, { data: view }] = await Promise.all([
    supabase
      .from("quiz_run_students")
      .select("*")
      .eq("run_id", runId)
      .eq("uid", uid)
      .maybeSingle(),
    supabase
      .from("quiz_views")
      .select("*")
      .eq("run_id", runId)
      .eq("quiz_id", quizId)
      .maybeSingle(),
  ]);

  if (!student || student.status !== "active") {
    throw new AppError("FORBIDDEN", "Not enrolled in this quiz session");
  }
  if (!view) {
    throw new AppError("NOT_FOUND", "Quiz session view not found");
  }

  const activeRoundId = (view.active_round_id as string | null) ?? null;
  const pacingMode =
    view.pacing_mode === "host_paced" || (!view.pacing_mode && activeRoundId)
      ? "host_paced"
      : "self_paced";
  const scoringMode =
    view.scoring_mode === "fixed" ? "fixed" : "time_weighted";

  let receipt: {
    roundId: string;
    receiptId: string;
    selectedOptionId: OptionId;
    receivedAt: string;
  } | null = null;

  if (pacingMode === "host_paced" && activeRoundId) {
    const { data: ans } = await supabase
      .from("quiz_answers")
      .select("request_id, selected_option_id, received_at")
      .eq("run_id", runId)
      .eq("round_id", activeRoundId)
      .eq("student_uid", uid)
      .maybeSingle();

    if (ans) {
      receipt = {
        roundId: activeRoundId,
        receiptId: ans.request_id as string,
        selectedOptionId: ans.selected_option_id as OptionId,
        receivedAt: serializeTimestamp(ans.received_at),
      };
    }
  }

  let selfPacedCompleted = Boolean(student.completed_at);
  let selfPacedQuestion = null;
  let hostPacedQuestion = null;

  if (pacingMode === "self_paced" && view.state === "question_open") {
    const sp = await getOrAdvanceSelfPacedQuestion(quizId, runId, uid);
    selfPacedCompleted = sp.completed;
    selfPacedQuestion = sp.question;
  } else if (pacingMode === "host_paced" && view.state === "question_open") {
    const { data: cq } = await supabase
      .from("quiz_current_questions")
      .select("*")
      .eq("run_id", runId)
      .maybeSingle();
    if (cq) {
      hostPacedQuestion = {
        roundId: cq.round_id as string,
        prompt: cq.prompt as string,
        options: cq.options as Array<{ id: OptionId; text: string }>,
        index: cq.question_index as number,
        points: cq.points as number,
        opensAtMs: Date.parse(cq.opens_at as string),
        closesAtMs: Date.parse(cq.closes_at as string),
        revision: cq.revision as number,
      };
    }
  }

  const teamNames = (view.team_names as Record<string, string>) ?? {};
  return {
    student: {
      publicStudentId: student.public_student_id as string,
      displayName: student.display_name as string,
      teamNumber: student.team_number as number,
      teamName:
        teamNames[String(student.team_number)] ??
        `Team ${student.team_number}`,
    },
    state: {
      quizId: view.quiz_id as string,
      title: view.title as string,
      state: view.state as string,
      revision: view.revision as number,
      questionIndex: view.question_index as number,
      questionCount: view.question_count as number,
      opensAtMs: view.opens_at ? Date.parse(view.opens_at as string) : null,
      closesAtMs: view.closes_at ? Date.parse(view.closes_at as string) : null,
      activeRoundId,
      leaderboardMode: view.leaderboard_mode as string,
      showCorrectness: view.show_correctness as string,
      pacingMode,
      scoringMode,
    },
    receipt,
    selfPacedCompleted,
    selfPacedQuestion,
    hostPacedQuestion,
  };
}
