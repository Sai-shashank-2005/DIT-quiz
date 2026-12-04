import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { nanoid } from "nanoid";
import { adminDb } from "@/lib/firebase-admin";
import {
  TEAM_NUMBERS,
  buildDefaultTeamNames,
  quizSettingsSchema,
  type OptionId,
  type QuizSettings,
} from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";
import { requireOwnedQuiz, serializeTimestamp } from "@/lib/quiz/server/quizzes";
import {
  buildJoinUrl,
  generateJoinToken,
  hashJoinToken,
} from "@/lib/quiz/server/tokens";
import {
  getOrAdvanceSelfPacedQuestion,
  shuffleQuestionIds,
} from "@/lib/quiz/server/self-paced";

export const MAX_STUDENTS_PER_RUN = 500;
const LOBBY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function createQuizRun(
  quizId: string,
  ownerUid: string,
  versionId: string,
  originFallback?: string,
): Promise<{ runId: string; joinUrl: string }> {
  const { ref: quizRef, data: quizData } = await requireOwnedQuiz(
    quizId,
    ownerUid,
  );
  const versionRef = quizRef.collection("versions").doc(versionId);
  const versionSnap = await versionRef.get();
  if (!versionSnap.exists) {
    throw new AppError("NOT_FOUND", "Published quiz version not found");
  }
  const versionData = versionSnap.data()!;
  const questionCount = (versionData.questionCount as number) ?? 0;
  if (questionCount <= 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Published version has no questions",
    );
  }

  const settings = quizSettingsSchema.parse(quizData.settings ?? {});
  const token = generateJoinToken();
  const tokenHash = hashJoinToken(token);
  const joinUrl = buildJoinUrl(token, originFallback);

  const runRef = quizRef.collection("runs").doc();
  const tokenRef = adminDb.collection("quizJoinTokens").doc(tokenHash);
  const viewRef = adminDb.collection("quizViews").doc(runRef.id);
  const boardRef = adminDb.collection("quizPublicBoards").doc(runRef.id);
  const auditRef = runRef.collection("audit").doc();

  const now = Timestamp.now();
  const expiresAt = Timestamp.fromMillis(now.toMillis() + LOBBY_TOKEN_TTL_MS);

  const batch = adminDb.batch();
  batch.set(runRef, {
    quizId,
    versionId,
    state: "lobby",
    revision: 0,
    questionIndex: -1,
    questionCount,
    activeRoundId: null,
    opensAt: null,
    closesAt: null,
    startedAt: null,
    endedAt: null,
    rosterLocked: false,
    enrolledCount: 0,
    settingsSnapshot: settings,
    leaderboardMode: "hidden",
    publicationRevision: 0,
    activeTokenHash: tokenHash,
    adminJoinUrl: joinUrl,
    createdBy: ownerUid,
    createdAt: now,
  });

  batch.set(tokenRef, {
    quizId,
    runId: runRef.id,
    expiresAt,
    revokedAt: null,
    createdAt: now,
  });

  batch.set(viewRef, {
    quizId,
    title: quizData.title as string,
    state: "lobby",
    revision: 0,
    questionIndex: -1,
    questionCount,
    opensAt: null,
    closesAt: null,
    activeRoundId: null,
    leaderboardMode: "hidden",
    rankingMode: settings.rankingMode,
    showCorrectness: settings.showCorrectness,
    pacingMode: settings.pacingMode,
    scoringMode: settings.scoringMode,
    teamNames: buildDefaultTeamNames(settings.teamNames),
  });

  batch.set(boardRef, {
    quizId,
    title: quizData.title as string,
    mode: "hidden",
    rankingMode: settings.rankingMode,
    publishedRevision: 0,
    updatedAt: now,
    individuals: [],
    teams: [],
  });

  batch.set(auditRef, {
    actorUid: ownerUid,
    action: "createRun",
    revision: 0,
    at: now,
    metadata: { versionId },
  });

  await batch.commit();

  return { runId: runRef.id, joinUrl };
}

export async function rotateRunJoinToken(
  quizId: string,
  runId: string,
  ownerUid: string,
  originFallback?: string,
): Promise<{ joinUrl: string }> {
  const { ref: quizRef } = await requireOwnedQuiz(quizId, ownerUid);
  const runRef = quizRef.collection("runs").doc(runId);

  const nextToken = generateJoinToken();
  const nextHash = hashJoinToken(nextToken);
  const joinUrl = buildJoinUrl(nextToken, originFallback);

  await adminDb.runTransaction(async (tx) => {
    const runSnap = await tx.get(runRef);
    if (!runSnap.exists) {
      throw new AppError("NOT_FOUND", "Quiz run not found");
    }
    const runData = runSnap.data()!;
    if (runData.state !== "lobby") {
      throw new AppError(
        "QUIZ_CLOSED",
        "Join token can only be rotated while in lobby",
      );
    }

    const now = Timestamp.now();
    const prevHash = runData.activeTokenHash as string | undefined;
    if (prevHash) {
      const prevTokenRef = adminDb.collection("quizJoinTokens").doc(prevHash);
      tx.update(prevTokenRef, { revokedAt: now });
    }

    const newTokenRef = adminDb.collection("quizJoinTokens").doc(nextHash);
    tx.set(newTokenRef, {
      quizId,
      runId,
      expiresAt: Timestamp.fromMillis(now.toMillis() + LOBBY_TOKEN_TTL_MS),
      revokedAt: null,
      createdAt: now,
    });

    const nextRev = ((runData.revision as number) ?? 0) + 1;
    tx.update(runRef, {
      activeTokenHash: nextHash,
      adminJoinUrl: joinUrl,
      revision: nextRev,
    });

    const auditRef = runRef.collection("audit").doc();
    tx.set(auditRef, {
      actorUid: ownerUid,
      action: "rotateToken",
      revision: nextRev,
      at: now,
      metadata: {},
    });
  });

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

  const tokenHash = hashJoinToken(token);
  const tokenSnap = await adminDb
    .collection("quizJoinTokens")
    .doc(tokenHash)
    .get();

  if (!tokenSnap.exists) {
    return { valid: false, reason: "This join link is invalid." };
  }

  const tokenData = tokenSnap.data()!;
  if (tokenData.revokedAt) {
    return { valid: false, reason: "This join link has been revoked." };
  }
  const expiresAt = tokenData.expiresAt as Timestamp;
  if (expiresAt.toMillis() < Date.now()) {
    return { valid: false, reason: "This join link has expired." };
  }

  const quizId = tokenData.quizId as string;
  const runId = tokenData.runId as string;

  const [quizSnap, runSnap] = await Promise.all([
    adminDb.collection("quizzes").doc(quizId).get(),
    adminDb
      .collection("quizzes")
      .doc(quizId)
      .collection("runs")
      .doc(runId)
      .get(),
  ]);

  if (!quizSnap.exists || !runSnap.exists) {
    return { valid: false, reason: "Quiz session not found." };
  }

  const runData = runSnap.data()!;
  if (runData.state !== "lobby" || runData.rosterLocked === true) {
    return {
      valid: false,
      reason: "Lobby is closed. The quiz has already started or ended.",
    };
  }

  const settings = quizSettingsSchema.parse(
    runData.settingsSnapshot ?? quizSnap.data()!.settings ?? {},
  );

  return {
    valid: true,
    quizId,
    runId,
    quizTitle: quizSnap.data()!.title as string,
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
): Promise<{ quizId: string; runId: string; publicStudentId: string }> {
  const tokenHash = hashJoinToken(input.token);
  const tokenRef = adminDb.collection("quizJoinTokens").doc(tokenHash);

  // Pre-check roster count outside the transaction so concurrent joins do not
  // contend on a single run document counter.
  const preTokenSnap = await tokenRef.get();
  if (!preTokenSnap.exists) {
    throw new AppError("NOT_FOUND", "Invalid join link");
  }
  const preTokenData = preTokenSnap.data()!;
  const preRunRef = adminDb
    .collection("quizzes")
    .doc(preTokenData.quizId as string)
    .collection("runs")
    .doc(preTokenData.runId as string);
  const preCountSnap = await preRunRef.collection("students").count().get();
  if (preCountSnap.data().count >= MAX_STUDENTS_PER_RUN) {
    throw new AppError(
      "CONFLICT",
      "Quiz lobby has reached maximum student capacity",
    );
  }

  return adminDb.runTransaction(async (tx) => {
    const tokenSnap = await tx.get(tokenRef);
    if (!tokenSnap.exists) {
      throw new AppError("NOT_FOUND", "Invalid join link");
    }
    const tokenData = tokenSnap.data()!;
    const quizId = tokenData.quizId as string;
    const runId = tokenData.runId as string;

    const runRef = adminDb
      .collection("quizzes")
      .doc(quizId)
      .collection("runs")
      .doc(runId);
    const studentRef = runRef.collection("students").doc(uid);
    const statsRef = runRef.collection("studentStats").doc(uid);

    const [runSnap, studentSnap] = await Promise.all([
      tx.get(runRef),
      tx.get(studentRef),
    ]);

    if (!runSnap.exists) {
      throw new AppError("NOT_FOUND", "Quiz run not found");
    }

    if (studentSnap.exists) {
      const existing = studentSnap.data()!;
      if (existing.status === "removed") {
        throw new AppError(
          "FORBIDDEN",
          "You were removed from this quiz session",
        );
      }
      return {
        quizId,
        runId,
        publicStudentId: existing.publicStudentId as string,
      };
    }

    if (tokenData.revokedAt) {
      throw new AppError("QUIZ_CLOSED", "This join link has been revoked");
    }
    const expiresAt = tokenData.expiresAt as Timestamp;
    if (expiresAt.toMillis() < Date.now()) {
      throw new AppError("QUIZ_CLOSED", "This join link has expired");
    }

    const runData = runSnap.data()!;
    if (runData.state !== "lobby" || runData.rosterLocked === true) {
      throw new AppError(
        "QUIZ_CLOSED",
        "Lobby is closed; joining is no longer permitted",
      );
    }

    const settings = quizSettingsSchema.parse(runData.settingsSnapshot ?? {});
    let questionOrder: string[] | undefined;
    if (settings.pacingMode === "self_paced") {
      const versionRef = adminDb
        .collection("quizzes")
        .doc(quizId)
        .collection("versions")
        .doc(runData.versionId as string);
      const versionSnap = await tx.get(versionRef);
      const orderedIds =
        (versionSnap.data()?.orderedQuestionIds as string[]) ?? [];
      questionOrder = shuffleQuestionIds(orderedIds);
    }

    const now = Timestamp.now();
    const publicStudentId = nanoid(10);

    tx.set(studentRef, {
      displayName: input.displayName,
      teamNumber: input.teamNumber,
      joinedAt: now,
      status: "active",
      publicStudentId,
      acknowledgedRules: true,
      ...(questionOrder
        ? {
            questionOrder,
            currentStepIndex: 0,
            currentStepOpensAt: null,
            currentStepClosesAt: null,
            completedAt: null,
          }
        : {}),
    });

    tx.set(statsRef, {
      totalPoints: 0,
      correctCount: 0,
      answeredCount: 0,
      teamNumber: input.teamNumber,
      updatedAt: now,
    });

    return { quizId, runId, publicStudentId };
  });
}

export async function getRunRoster(
  quizId: string,
  runId: string,
  ownerUid: string,
) {
  const { ref: quizRef } = await requireOwnedQuiz(quizId, ownerUid);
  const runRef = quizRef.collection("runs").doc(runId);
  const runSnap = await runRef.get();
  if (!runSnap.exists) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const studentsSnap = await runRef
    .collection("students")
    .orderBy("joinedAt", "asc")
    .get();

  const teamCounts: Record<string, number> = {};
  for (const num of TEAM_NUMBERS) {
    teamCounts[String(num)] = 0;
  }

  const students = studentsSnap.docs.map((doc) => {
    const s = doc.data();
    if (s.status === "active") {
      const key = String(s.teamNumber);
      teamCounts[key] = (teamCounts[key] ?? 0) + 1;
    }
    return {
      uid: doc.id,
      displayName: s.displayName as string,
      teamNumber: s.teamNumber as number,
      status: s.status as "active" | "removed",
      publicStudentId: s.publicStudentId as string,
      joinedAt: serializeTimestamp(s.joinedAt),
      currentStepIndex:
        typeof s.currentStepIndex === "number" ? s.currentStepIndex : 0,
      completed: Boolean(s.completedAt),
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
  const { ref: quizRef } = await requireOwnedQuiz(quizId, ownerUid);
  const runRef = quizRef.collection("runs").doc(runId);
  const studentRef = runRef.collection("students").doc(targetUid);
  const statsRef = runRef.collection("studentStats").doc(targetUid);

  await adminDb.runTransaction(async (tx) => {
    const [runSnap, studentSnap] = await Promise.all([
      tx.get(runRef),
      tx.get(studentRef),
    ]);
    if (!runSnap.exists) throw new AppError("NOT_FOUND", "Run not found");
    if (!studentSnap.exists)
      throw new AppError("NOT_FOUND", "Student not found");

    const runData = runSnap.data()!;
    if (runData.state !== "lobby") {
      throw new AppError(
        "QUIZ_CLOSED",
        "Roster edits are only allowed while in lobby",
      );
    }

    const updates: Record<string, unknown> = {};
    if (patch.displayName !== undefined) updates.displayName = patch.displayName;
    if (patch.teamNumber !== undefined) updates.teamNumber = patch.teamNumber;
    if (patch.status !== undefined) updates.status = patch.status;

    tx.update(studentRef, updates);
    if (patch.teamNumber !== undefined) {
      tx.update(statsRef, {
        teamNumber: patch.teamNumber,
        updatedAt: Timestamp.now(),
      });
    }

    const auditRef = runRef.collection("audit").doc();
    tx.set(auditRef, {
      actorUid: ownerUid,
      action: "updateRosterStudent",
      revision: (runData.revision as number) ?? 0,
      at: Timestamp.now(),
      metadata: {
        publicStudentId: studentSnap.data()!.publicStudentId,
        teamNumber: patch.teamNumber ?? null,
        status: patch.status ?? null,
      },
    });
  });

  return { ok: true };
}

export async function getStudentMe(quizId: string, runId: string, uid: string) {
  const runRef = adminDb
    .collection("quizzes")
    .doc(quizId)
    .collection("runs")
    .doc(runId);
  const studentRef = runRef.collection("students").doc(uid);
  const viewRef = adminDb.collection("quizViews").doc(runId);

  const [studentSnap, viewSnap] = await Promise.all([
    studentRef.get(),
    viewRef.get(),
  ]);

  if (!studentSnap.exists || studentSnap.data()!.status !== "active") {
    throw new AppError("FORBIDDEN", "Not enrolled in this quiz session");
  }
  if (!viewSnap.exists) {
    throw new AppError("NOT_FOUND", "Quiz session view not found");
  }

  const student = studentSnap.data()!;
  const view = viewSnap.data()!;
  const activeRoundId = (view.activeRoundId as string | null) ?? null;
  const pacingMode =
    view.pacingMode === "host_paced" || (!view.pacingMode && activeRoundId)
      ? "host_paced"
      : "self_paced";
  const scoringMode =
    view.scoringMode === "fixed" ? "fixed" : "time_weighted";

  let receipt: {
    roundId: string;
    receiptId: string;
    selectedOptionId: OptionId;
    receivedAt: string;
  } | null = null;

  if (pacingMode === "host_paced" && activeRoundId) {
    const answerSnap = await runRef
      .collection("rounds")
      .doc(activeRoundId)
      .collection("answers")
      .doc(uid)
      .get();
    if (answerSnap.exists) {
      const a = answerSnap.data()!;
      receipt = {
        roundId: activeRoundId,
        receiptId: a.requestId as string,
        selectedOptionId: a.selectedOptionId as OptionId,
        receivedAt: serializeTimestamp(a.receivedAt),
      };
    }
  }

  let selfPacedCompleted = Boolean(student.completedAt);
  let selfPacedQuestion = null;
  if (pacingMode === "self_paced" && view.state === "question_open") {
    const sp = await getOrAdvanceSelfPacedQuestion(quizId, runId, uid);
    selfPacedCompleted = sp.completed;
    selfPacedQuestion = sp.question;
  }

  return {
    student: {
      publicStudentId: student.publicStudentId as string,
      displayName: student.displayName as string,
      teamNumber: student.teamNumber as number,
      teamName:
        (view.teamNames as Record<string, string> | undefined)?.[
          String(student.teamNumber)
        ] ?? `Team ${student.teamNumber}`,
    },
    state: {
      quizId: view.quizId as string,
      title: view.title as string,
      state: view.state as string,
      revision: view.revision as number,
      questionIndex: view.questionIndex as number,
      questionCount: view.questionCount as number,
      opensAtMs:
        view.opensAt instanceof Timestamp ? view.opensAt.toMillis() : null,
      closesAtMs:
        view.closesAt instanceof Timestamp ? view.closesAt.toMillis() : null,
      activeRoundId,
      leaderboardMode: view.leaderboardMode as string,
      showCorrectness: view.showCorrectness as string,
      pacingMode,
      scoringMode,
    },
    receipt,
    selfPacedCompleted,
    selfPacedQuestion,
  };
}
