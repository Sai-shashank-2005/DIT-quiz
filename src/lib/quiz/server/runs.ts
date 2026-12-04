import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import {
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
import { requireOwnedQuiz, serializeTimestamp } from "@/lib/quiz/server/quizzes";
import { buildSelfPacedRoundId } from "@/lib/quiz/server/self-paced";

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
  const { ref: quizRef, data: quizData } = await requireOwnedQuiz(
    quizId,
    ownerUid,
  );
  const runRef = quizRef.collection("runs").doc(runId);
  const viewRef = adminDb.collection("quizViews").doc(runId);
  const currentQuestionRef = viewRef.collection("current").doc("question");
  const idempotencyRef = runRef
    .collection("controlRequests")
    .doc(input.requestId);

  const txResult = await adminDb.runTransaction(async (tx) => {
    const [existingReqSnap, runSnap] = await Promise.all([
      tx.get(idempotencyRef),
      tx.get(runRef),
    ]);

    if (existingReqSnap.exists) {
      const prev = existingReqSnap.data()!;
      return {
        idempotentHit: true,
        revision: prev.revision as number,
        state: prev.state as RunState,
        leaderboardMode: prev.leaderboardMode as LeaderboardMode,
        shouldPublishBoard: false,
        reconcile: false,
      };
    }

    if (!runSnap.exists) {
      throw new AppError("NOT_FOUND", "Quiz run not found");
    }

    const runData = runSnap.data()!;
    const currentState = runData.state as RunState;
    const currentRevision = (runData.revision as number) ?? 0;
    const questionIndex = (runData.questionIndex as number) ?? -1;
    const questionCount = (runData.questionCount as number) ?? 0;
    let enrolledCount = (runData.enrolledCount as number) ?? 0;
    const versionId = runData.versionId as string;
    const currentLeaderboardMode =
      (runData.leaderboardMode as LeaderboardMode) ?? "hidden";
    const settings = quizSettingsSchema.parse(
      runData.settingsSnapshot ?? quizData.settings ?? {},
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

    const versionRef = quizRef.collection("versions").doc(versionId);
    const activeRoundId = (runData.activeRoundId as string | null) ?? null;

    // Perform all reads before writes (including active student check on start)
    let versionSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    let activeRoundSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    if (input.action === "start") {
      const activeStudentsSnap = await tx.get(
        runRef.collection("students").where("status", "==", "active").limit(1),
      );
      if (!activeStudentsSnap.empty) {
        enrolledCount = Math.max(enrolledCount, 1);
      } else {
        enrolledCount = 0;
      }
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

    if (input.action === "start" || input.action === "nextQuestion") {
      versionSnap = await tx.get(versionRef);
    }
    if (
      activeRoundId &&
      (input.action === "closeQuestion" || input.action === "end")
    ) {
      activeRoundSnap = await tx.get(
        runRef.collection("rounds").doc(activeRoundId),
      );
    }

    const targetIndex = check.nextQuestionIndex ?? questionIndex;
    let nextQuestionSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    const orderedIds =
      (versionSnap?.data()?.orderedQuestionIds as string[]) ?? [];
    if (
      !isSelfPaced &&
      (input.action === "start" || input.action === "nextQuestion")
    ) {
      const qId = orderedIds[targetIndex];
      if (!qId) {
        throw new AppError("NOT_FOUND", "Question not found in published version");
      }
      nextQuestionSnap = await tx.get(
        versionRef.collection("questions").doc(qId),
      );
      if (!nextQuestionSnap.exists) {
        throw new AppError("NOT_FOUND", "Question document missing");
      }
    }

    const now = Timestamp.now();
    const nextRevision = currentRevision + 1;
    let nextLeaderboardMode = currentLeaderboardMode;
    let nextActiveRoundId = activeRoundId;
    let nextOpensAt: Timestamp | null =
      (runData.opensAt as Timestamp | null) ?? null;
    let nextClosesAt: Timestamp | null =
      (runData.closesAt as Timestamp | null) ?? null;
    let shouldPublishBoard = false;
    let reconcile = false;

    const runUpdates: Record<string, unknown> = {
      state: check.nextState,
      revision: nextRevision,
      questionIndex: targetIndex,
    };

    if (input.action === "start" && isSelfPaced) {
      runUpdates.rosterLocked = true;
      runUpdates.startedAt = now;
      runUpdates.activeRoundId = null;
      runUpdates.opensAt = null;
      runUpdates.closesAt = null;
      nextActiveRoundId = null;
      nextOpensAt = null;
      nextClosesAt = null;
      const activeTokenHash = runData.activeTokenHash as string | undefined;
      if (activeTokenHash) {
        tx.update(adminDb.collection("quizJoinTokens").doc(activeTokenHash), {
          revokedAt: now,
        });
      }
    } else if (input.action === "start" || input.action === "nextQuestion") {
      const qData = nextQuestionSnap!.data()!;
      const durationSec = (qData.durationSec as number) ?? 30;
      const opensAt = now;
      const closesAt = Timestamp.fromMillis(
        now.toMillis() + durationSec * 1000,
      );
      const newRoundRef = runRef.collection("rounds").doc();

      tx.set(newRoundRef, {
        questionId: nextQuestionSnap!.id,
        index: targetIndex,
        openedAt: opensAt,
        scheduledClosesAt: closesAt,
        effectiveClosedAt: null,
        status: "open",
      });

      if (input.action === "start") {
        runUpdates.rosterLocked = true;
        runUpdates.startedAt = now;
        const activeTokenHash = runData.activeTokenHash as string | undefined;
        if (activeTokenHash) {
          tx.update(adminDb.collection("quizJoinTokens").doc(activeTokenHash), {
            revokedAt: now,
          });
        }
      }

      nextActiveRoundId = newRoundRef.id;
      nextOpensAt = opensAt;
      nextClosesAt = closesAt;
      runUpdates.activeRoundId = newRoundRef.id;
      runUpdates.opensAt = opensAt;
      runUpdates.closesAt = closesAt;

      // Publish sanitized question (no correctOptionId or explanation!)
      tx.set(currentQuestionRef, {
        roundId: newRoundRef.id,
        prompt: qData.prompt as string,
        options: qData.options as Array<{ id: OptionId; text: string }>,
        index: targetIndex,
        points: (qData.points as number) ?? 100,
        opensAt,
        closesAt,
        revision: nextRevision,
      });
    } else if (input.action === "closeQuestion") {
      if (activeRoundSnap?.exists) {
        const scheduledClosesAt = activeRoundSnap.data()!
          .scheduledClosesAt as Timestamp;
        const effectiveMs = Math.min(
          now.toMillis(),
          scheduledClosesAt.toMillis(),
        );
        tx.update(activeRoundSnap.ref, {
          status: "closed",
          effectiveClosedAt: Timestamp.fromMillis(effectiveMs),
        });
      }
      tx.delete(currentQuestionRef);
      nextOpensAt = null;
      nextClosesAt = null;
      runUpdates.opensAt = null;
      runUpdates.closesAt = null;
      if (currentLeaderboardMode === "live") {
        shouldPublishBoard = true;
      }
    } else if (input.action === "end") {
      if (activeRoundSnap?.exists && activeRoundSnap.data()!.status === "open") {
        const scheduledClosesAt = activeRoundSnap.data()!
          .scheduledClosesAt as Timestamp;
        const effectiveMs = Math.min(
          now.toMillis(),
          scheduledClosesAt.toMillis(),
        );
        tx.update(activeRoundSnap.ref, {
          status: "closed",
          effectiveClosedAt: Timestamp.fromMillis(effectiveMs),
        });
      }
      const activeTokenHash = runData.activeTokenHash as string | undefined;
      if (activeTokenHash) {
        tx.update(adminDb.collection("quizJoinTokens").doc(activeTokenHash), {
          revokedAt: now,
        });
      }
      tx.delete(currentQuestionRef);
      nextOpensAt = null;
      nextClosesAt = null;
      runUpdates.rosterLocked = true;
      runUpdates.endedAt = now;
      runUpdates.opensAt = null;
      runUpdates.closesAt = null;
      reconcile = true;
      if (currentLeaderboardMode !== "hidden") {
        shouldPublishBoard = true;
      }
    } else if (input.action === "cancel") {
      const activeTokenHash = runData.activeTokenHash as string | undefined;
      if (activeTokenHash) {
        tx.update(adminDb.collection("quizJoinTokens").doc(activeTokenHash), {
          revokedAt: now,
        });
      }
      tx.delete(currentQuestionRef);
      runUpdates.rosterLocked = true;
    } else if (input.action === "setLeaderboardMode" && input.mode) {
      nextLeaderboardMode = input.mode;
      runUpdates.leaderboardMode = input.mode;
      shouldPublishBoard = true;
      reconcile = currentState === "ended" && input.mode !== "hidden";
    }

    tx.update(runRef, runUpdates);

    tx.set(
      viewRef,
      {
        quizId,
        title: quizData.title as string,
        state: check.nextState,
        revision: nextRevision,
        questionIndex: targetIndex,
        questionCount,
        opensAt: nextOpensAt,
        closesAt: nextClosesAt,
        activeRoundId: nextActiveRoundId,
        leaderboardMode: nextLeaderboardMode,
        rankingMode: settings.rankingMode,
        showCorrectness: settings.showCorrectness,
        pacingMode: settings.pacingMode,
        scoringMode: settings.scoringMode,
        teamNames: buildDefaultTeamNames(settings.teamNames),
      },
      { merge: true },
    );

    tx.set(idempotencyRef, {
      action: input.action,
      revision: nextRevision,
      state: check.nextState,
      leaderboardMode: nextLeaderboardMode,
      at: now,
    });

    const auditRef = runRef.collection("audit").doc();
    tx.set(auditRef, {
      actorUid: ownerUid,
      action: input.action,
      revision: nextRevision,
      at: now,
      metadata: {
        questionIndex: targetIndex,
        ...(input.mode ? { leaderboardMode: input.mode } : {}),
      },
    });

    return {
      idempotentHit: false,
      revision: nextRevision,
      state: check.nextState,
      leaderboardMode: nextLeaderboardMode,
      shouldPublishBoard,
      reconcile,
      precreateRounds:
        input.action === "start" && isSelfPaced ? orderedIds : ([] as string[]),
    };
  });

  if (txResult.idempotentHit) {
    return {
      revision: txResult.revision,
      state: txResult.state,
      leaderboardMode: txResult.leaderboardMode,
    };
  }

  // Pre-create canonical self-paced round docs in batches so 100+ concurrent
  // answer submissions never contend creating shared round documents.
  const precreateRounds = txResult.precreateRounds ?? [];
  if (precreateRounds.length > 0) {
    const now = Timestamp.now();
    for (let i = 0; i < precreateRounds.length; i += 400) {
      const batch = adminDb.batch();
      const slice = precreateRounds.slice(i, i + 400);
      for (let j = 0; j < slice.length; j++) {
        const qId = slice[j];
        const roundRef = runRef
          .collection("rounds")
          .doc(buildSelfPacedRoundId(qId));
        batch.set(
          roundRef,
          {
            questionId: qId,
            index: i + j,
            openedAt: now,
            status: "open",
          },
          { merge: true },
        );
      }
      await batch.commit();
    }
  }

  let publicationStale = false;
  if (txResult.shouldPublishBoard) {
    const pub = await publishLeaderboardSnapshot({
      quizId,
      runId,
      expectedRevision: txResult.revision,
      expectedMode: txResult.leaderboardMode,
      reconcile: txResult.reconcile,
    });
    publicationStale = pub.stale;
  }

  return {
    revision: txResult.revision,
    state: txResult.state,
    leaderboardMode: txResult.leaderboardMode,
    ...(publicationStale ? { publicationStale } : {}),
  };
}

export async function getHostRunDetails(
  quizId: string,
  runId: string,
  ownerUid: string,
) {
  const { ref: quizRef, data: quizData } = await requireOwnedQuiz(
    quizId,
    ownerUid,
  );
  const runRef = quizRef.collection("runs").doc(runId);
  const runSnap = await runRef.get();
  if (!runSnap.exists) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }
  const run = runSnap.data()!;
  const versionId = run.versionId as string;
  const versionSnap = await quizRef.collection("versions").doc(versionId).get();
  const orderedIds =
    (versionSnap.data()?.orderedQuestionIds as string[]) ?? [];

  const settings = quizSettingsSchema.parse(
    run.settingsSnapshot ?? quizData.settings ?? {},
  );

  const qIndex = (run.questionIndex as number) ?? -1;
  let activeQuestion: {
    prompt: string;
    options: Array<{ id: OptionId; text: string }>;
    durationSec: number;
    points: number;
  } | null = null;

  if (
    settings.pacingMode === "host_paced" &&
    qIndex >= 0 &&
    orderedIds[qIndex]
  ) {
    const qSnap = await quizRef
      .collection("versions")
      .doc(versionId)
      .collection("questions")
      .doc(orderedIds[qIndex])
      .get();
    if (qSnap.exists) {
      const qd = qSnap.data()!;
      activeQuestion = {
        prompt: qd.prompt as string,
        options: qd.options as Array<{ id: OptionId; text: string }>,
        durationSec: qd.durationSec as number,
        points: qd.points as number,
      };
    }
  }

  const [submissionCount, activeCountSnap] = await Promise.all([
    run.activeRoundId
      ? runRef
          .collection("rounds")
          .doc(run.activeRoundId as string)
          .collection("answers")
          .count()
          .get()
          .then((s) => s.data().count)
      : Promise.resolve(0),
    runRef
      .collection("students")
      .where("status", "==", "active")
      .count()
      .get(),
  ]);

  return {
    quizTitle: quizData.title as string,
    run: {
      id: runSnap.id,
      quizId,
      versionId,
      state: run.state as RunState,
      revision: (run.revision as number) ?? 0,
      questionIndex: qIndex,
      questionCount: (run.questionCount as number) ?? 0,
      activeRoundId: (run.activeRoundId as string | null) ?? null,
      opensAtMs:
        run.opensAt instanceof Timestamp ? run.opensAt.toMillis() : null,
      closesAtMs:
        run.closesAt instanceof Timestamp ? run.closesAt.toMillis() : null,
      rosterLocked: Boolean(run.rosterLocked),
      enrolledCount: activeCountSnap.data().count,
      leaderboardMode: (run.leaderboardMode as LeaderboardMode) ?? "hidden",
      adminJoinUrl: (run.adminJoinUrl as string) || "",
      createdAt: serializeTimestamp(run.createdAt),
      teamNames: buildDefaultTeamNames(settings.teamNames),
      rankingMode: settings.rankingMode,
      pacingMode: settings.pacingMode,
      scoringMode: settings.scoringMode,
    },
    activeQuestion,
    submissionCount,
  };
}
