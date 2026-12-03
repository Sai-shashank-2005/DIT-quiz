import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { quizSettingsSchema, type OptionId } from "@/lib/quiz/schemas";
import { calculateQuestionScore } from "@/lib/quiz/scoring";
import { isWithinServerDeadline } from "@/lib/quiz/state-machine";
import { AppError } from "@/lib/quiz/server/http";
import { publishLeaderboardSnapshot } from "@/lib/quiz/server/leaderboard";
import {
  buildSanitizedQuestion,
  buildSelfPacedRoundId,
  type SanitizedSelfPacedQuestion,
} from "@/lib/quiz/server/self-paced";

export interface SubmitAnswerInput {
  quizId: string;
  runId: string;
  uid: string;
  roundId: string;
  selectedOptionId: OptionId;
  requestId: string;
}

export interface SubmitAnswerReceipt {
  accepted: true;
  receiptId: string;
  receivedAt: string;
  selectedOptionId: OptionId;
  nextQuestion?: SanitizedSelfPacedQuestion | null;
  completed?: boolean;
}

export async function submitQuizAnswer(
  input: SubmitAnswerInput,
): Promise<SubmitAnswerReceipt> {
  const receivedAt = Timestamp.now();
  const receivedAtMs = receivedAt.toMillis();

  const quizRef = adminDb.collection("quizzes").doc(input.quizId);
  const runRef = quizRef.collection("runs").doc(input.runId);
  const studentRef = runRef.collection("students").doc(input.uid);
  const roundRef = runRef.collection("rounds").doc(input.roundId);
  const answerRef = roundRef.collection("answers").doc(input.uid);
  const statsRef = runRef.collection("studentStats").doc(input.uid);

  const txOutcome = await adminDb.runTransaction(async (tx) => {
    const [runSnap, studentSnap, roundSnap, answerSnap, statsSnap] =
      await Promise.all([
        tx.get(runRef),
        tx.get(studentRef),
        tx.get(roundRef),
        tx.get(answerRef),
        tx.get(statsRef),
      ]);

    if (!runSnap.exists) {
      throw new AppError("NOT_FOUND", "Quiz run not found");
    }
    if (!studentSnap.exists || studentSnap.data()!.status !== "active") {
      throw new AppError("FORBIDDEN", "Not enrolled in this quiz run");
    }

    const runData = runSnap.data()!;
    const studentData = studentSnap.data()!;
    const settings = quizSettingsSchema.parse(runData.settingsSnapshot ?? {});
    const isSelfPaced = settings.pacingMode === "self_paced";
    const versionId = runData.versionId as string;
    const versionRef = quizRef.collection("versions").doc(versionId);
    const revision = (runData.revision as number) ?? 0;

    // Idempotent retry check (allowed even after round closes or step advances)
    if (answerSnap.exists) {
      const existing = answerSnap.data()!;
      if (existing.selectedOptionId === input.selectedOptionId) {
        const prevReceivedAt = existing.receivedAt as Timestamp;
        let nextQuestion: SanitizedSelfPacedQuestion | null = null;
        let completed = false;
        if (isSelfPaced) {
          const questionOrder = (studentData.questionOrder as string[]) ?? [];
          const currentStep =
            typeof studentData.currentStepIndex === "number"
              ? studentData.currentStepIndex
              : 0;
          if (studentData.completedAt || currentStep >= questionOrder.length) {
            completed = true;
          } else {
            const curQId = questionOrder[currentStep];
            const curQSnap = await tx.get(
              versionRef.collection("questions").doc(curQId),
            );
            if (curQSnap.exists) {
              const opensAtMs =
                studentData.currentStepOpensAt instanceof Timestamp
                  ? studentData.currentStepOpensAt.toMillis()
                  : receivedAtMs;
              const closesAtMs =
                studentData.currentStepClosesAt instanceof Timestamp
                  ? studentData.currentStepClosesAt.toMillis()
                  : receivedAtMs;
              nextQuestion = buildSanitizedQuestion(
                curQId,
                curQSnap.data()!,
                currentStep,
                opensAtMs,
                closesAtMs,
                revision,
                settings.defaultPoints,
              );
            }
          }
        }
        return {
          receipt: {
            accepted: true as const,
            receiptId: existing.requestId as string,
            receivedAt: prevReceivedAt.toDate().toISOString(),
            selectedOptionId: existing.selectedOptionId as OptionId,
            ...(isSelfPaced ? { nextQuestion, completed } : {}),
          },
          shouldPublishLive: false,
          runRevision: revision,
          leaderboardMode: runData.leaderboardMode as string,
        };
      }
      throw new AppError(
        "CONFLICT",
        "Answer already submitted for this question and cannot be changed.",
      );
    }

    if (runData.state !== "question_open") {
      throw new AppError("QUIZ_CLOSED", "Question is no longer open.");
    }

    if (isSelfPaced) {
      const questionOrder = (studentData.questionOrder as string[]) ?? [];
      const currentStep =
        typeof studentData.currentStepIndex === "number"
          ? studentData.currentStepIndex
          : 0;

      if (studentData.completedAt || currentStep >= questionOrder.length) {
        throw new AppError("QUIZ_CLOSED", "You have completed all questions.");
      }

      const currentQuestionId = questionOrder[currentStep];
      if (buildSelfPacedRoundId(currentQuestionId) !== input.roundId) {
        throw new AppError(
          "CONFLICT",
          "Submitted answer does not match your active question.",
        );
      }

      const opensAtTs = studentData.currentStepOpensAt as Timestamp | null;
      const closesAtTs = studentData.currentStepClosesAt as Timestamp | null;
      if (!opensAtTs || !closesAtTs) {
        throw new AppError("CONFLICT", "Question timer has not started yet.");
      }
      const opensAtMs = opensAtTs.toMillis();
      const closesAtMs = closesAtTs.toMillis();

      if (
        !isWithinServerDeadline(receivedAtMs, opensAtMs, closesAtMs) ||
        Date.now() >= closesAtMs
      ) {
        throw new AppError("DEADLINE_PASSED", "Time is up for this question.");
      }

      const nextStep = currentStep + 1;
      const hasNext = nextStep < questionOrder.length;
      const nextQuestionId = hasNext ? questionOrder[nextStep] : null;

      const [versionSnap, questionSnap, nextQuestionSnap] = await Promise.all([
        tx.get(versionRef),
        tx.get(versionRef.collection("questions").doc(currentQuestionId)),
        nextQuestionId
          ? tx.get(versionRef.collection("questions").doc(nextQuestionId))
          : Promise.resolve(null),
      ]);

      if (!questionSnap.exists) {
        throw new AppError("NOT_FOUND", "Immutable question record missing");
      }

      const questionData = questionSnap.data()!;
      const options =
        (questionData.options as Array<{ id: OptionId; text: string }>) ?? [];
      if (!options.some((o) => o.id === input.selectedOptionId)) {
        throw new AppError("VALIDATION_ERROR", "Invalid option selected");
      }

      const correctOptionId = questionData.correctOptionId as OptionId;
      const maxPoints =
        (questionData.points as number) ?? settings.defaultPoints;
      const maxDurationSec =
        (questionData.durationSec as number) ?? settings.defaultDurationSec;
      const isCorrect = input.selectedOptionId === correctOptionId;
      const elapsedMs = Math.max(0, receivedAtMs - opensAtMs);
      const score = calculateQuestionScore({
        maxPoints,
        isCorrect,
        elapsedMs,
        maxDurationSec,
        scoringMode: settings.scoringMode,
      });
      const teamNumber = studentData.teamNumber as number;

      const orderedIds =
        (versionSnap.data()?.orderedQuestionIds as string[]) ?? [];
      const canonicalIndex = orderedIds.indexOf(currentQuestionId);

      if (!roundSnap.exists) {
        tx.set(roundRef, {
          questionId: currentQuestionId,
          index: canonicalIndex >= 0 ? canonicalIndex : currentStep,
          openedAt: opensAtTs,
          scheduledClosesAt: closesAtTs,
          effectiveClosedAt: null,
          status: "open",
        });
      }

      tx.create(answerRef, {
        selectedOptionId: input.selectedOptionId,
        isCorrect,
        awardedPoints: score.awardedPoints,
        basePoints: score.basePoints,
        timeBonus: score.timeBonus,
        responseTimeMs: elapsedMs,
        receivedAt,
        teamNumber,
        studentUid: input.uid,
        requestId: input.requestId,
        questionId: currentQuestionId,
        shuffledStepIndex: currentStep,
      });

      if (statsSnap.exists) {
        tx.update(statsRef, {
          totalPoints: FieldValue.increment(score.awardedPoints),
          correctCount: FieldValue.increment(isCorrect ? 1 : 0),
          answeredCount: FieldValue.increment(1),
          updatedAt: receivedAt,
        });
      } else {
        tx.set(statsRef, {
          totalPoints: score.awardedPoints,
          correctCount: isCorrect ? 1 : 0,
          answeredCount: 1,
          teamNumber,
          updatedAt: receivedAt,
        });
      }

      let nextQuestion: SanitizedSelfPacedQuestion | null = null;
      let completed = false;

      if (hasNext && nextQuestionSnap?.exists && nextQuestionId) {
        const nextQData = nextQuestionSnap.data()!;
        const nextDurationSec =
          (nextQData.durationSec as number) ?? settings.defaultDurationSec;
        const nextOpensAt = receivedAt;
        const nextClosesAt = Timestamp.fromMillis(
          receivedAtMs + nextDurationSec * 1000,
        );

        tx.update(studentRef, {
          currentStepIndex: nextStep,
          currentStepOpensAt: nextOpensAt,
          currentStepClosesAt: nextClosesAt,
        });

        nextQuestion = buildSanitizedQuestion(
          nextQuestionId,
          nextQData,
          nextStep,
          nextOpensAt.toMillis(),
          nextClosesAt.toMillis(),
          revision,
          settings.defaultPoints,
        );
      } else {
        completed = true;
        tx.update(studentRef, {
          currentStepIndex: nextStep,
          currentStepOpensAt: null,
          currentStepClosesAt: null,
          completedAt: receivedAt,
        });
      }

      return {
        receipt: {
          accepted: true as const,
          receiptId: input.requestId,
          receivedAt: receivedAt.toDate().toISOString(),
          selectedOptionId: input.selectedOptionId,
          nextQuestion,
          completed,
        },
        shouldPublishLive: runData.leaderboardMode === "live",
        runRevision: revision,
        leaderboardMode: runData.leaderboardMode as string,
      };
    }

    // Host-paced flow
    if (runData.activeRoundId !== input.roundId) {
      throw new AppError(
        "CONFLICT",
        "Submitted round does not match the active question.",
      );
    }
    if (!roundSnap.exists) {
      throw new AppError("NOT_FOUND", "Question round not found");
    }

    const roundData = roundSnap.data()!;
    if (roundData.status !== "open") {
      throw new AppError("QUIZ_CLOSED", "Question round has closed.");
    }

    const opensAtMs = (roundData.openedAt as Timestamp).toMillis();
    const closesAtMs = (roundData.scheduledClosesAt as Timestamp).toMillis();

    // Conservative deadline check on both capture time and transaction commit time
    if (
      !isWithinServerDeadline(receivedAtMs, opensAtMs, closesAtMs) ||
      Date.now() >= closesAtMs
    ) {
      throw new AppError("DEADLINE_PASSED", "Time is up for this question.");
    }

    const questionId = roundData.questionId as string;
    const questionRef = versionRef.collection("questions").doc(questionId);

    const questionSnap = await tx.get(questionRef);
    if (!questionSnap.exists) {
      throw new AppError("NOT_FOUND", "Immutable question record missing");
    }

    const questionData = questionSnap.data()!;
    const options =
      (questionData.options as Array<{ id: OptionId; text: string }>) ?? [];
    if (!options.some((o) => o.id === input.selectedOptionId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid option selected");
    }

    const correctOptionId = questionData.correctOptionId as OptionId;
    const maxPoints = (questionData.points as number) ?? settings.defaultPoints;
    const maxDurationSec =
      (questionData.durationSec as number) ?? settings.defaultDurationSec;
    const isCorrect = input.selectedOptionId === correctOptionId;
    const elapsedMs = Math.max(0, receivedAtMs - opensAtMs);
    const score = calculateQuestionScore({
      maxPoints,
      isCorrect,
      elapsedMs,
      maxDurationSec,
      scoringMode: settings.scoringMode,
    });
    const teamNumber = studentData.teamNumber as number;

    tx.create(answerRef, {
      selectedOptionId: input.selectedOptionId,
      isCorrect,
      awardedPoints: score.awardedPoints,
      basePoints: score.basePoints,
      timeBonus: score.timeBonus,
      responseTimeMs: elapsedMs,
      receivedAt,
      teamNumber,
      studentUid: input.uid,
      requestId: input.requestId,
    });

    if (statsSnap.exists) {
      tx.update(statsRef, {
        totalPoints: FieldValue.increment(score.awardedPoints),
        correctCount: FieldValue.increment(isCorrect ? 1 : 0),
        answeredCount: FieldValue.increment(1),
        updatedAt: receivedAt,
      });
    } else {
      tx.set(statsRef, {
        totalPoints: score.awardedPoints,
        correctCount: isCorrect ? 1 : 0,
        answeredCount: 1,
        teamNumber,
        updatedAt: receivedAt,
      });
    }

    return {
      receipt: {
        accepted: true as const,
        receiptId: input.requestId,
        receivedAt: receivedAt.toDate().toISOString(),
        selectedOptionId: input.selectedOptionId,
      },
      shouldPublishLive: false,
      runRevision: revision,
      leaderboardMode: runData.leaderboardMode as string,
    };
  });

  if (txOutcome.shouldPublishLive && txOutcome.leaderboardMode === "live") {
    await publishLeaderboardSnapshot({
      quizId: input.quizId,
      runId: input.runId,
      expectedRevision: txOutcome.runRevision,
      expectedMode: "live",
      reconcile: false,
    }).catch(() => {
      // Best-effort live leaderboard refresh; answer submission already committed
    });
  }

  return txOutcome.receipt;
}
