import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import type { OptionId } from "@/lib/quiz/schemas";
import { isWithinServerDeadline } from "@/lib/quiz/state-machine";
import { AppError } from "@/lib/quiz/server/http";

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

  return adminDb.runTransaction(async (tx) => {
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

    // Idempotent retry check (allowed even after round closes)
    if (answerSnap.exists) {
      const existing = answerSnap.data()!;
      if (existing.selectedOptionId === input.selectedOptionId) {
        const prevReceivedAt = existing.receivedAt as Timestamp;
        return {
          accepted: true,
          receiptId: existing.requestId as string,
          receivedAt: prevReceivedAt.toDate().toISOString(),
          selectedOptionId: existing.selectedOptionId as OptionId,
        };
      }
      throw new AppError(
        "CONFLICT",
        "Answer already submitted for this question and cannot be changed.",
      );
    }

    const runData = runSnap.data()!;
    if (runData.state !== "question_open") {
      throw new AppError("QUIZ_CLOSED", "Question is no longer open.");
    }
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

    const versionId = runData.versionId as string;
    const questionId = roundData.questionId as string;
    const questionRef = quizRef
      .collection("versions")
      .doc(versionId)
      .collection("questions")
      .doc(questionId);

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
    const points = (questionData.points as number) ?? 0;
    const isCorrect = input.selectedOptionId === correctOptionId;
    const awardedPoints = isCorrect ? points : 0;
    const teamNumber = studentSnap.data()!.teamNumber as number;

    tx.create(answerRef, {
      selectedOptionId: input.selectedOptionId,
      isCorrect,
      awardedPoints,
      receivedAt,
      teamNumber,
      studentUid: input.uid,
      requestId: input.requestId,
    });

    if (statsSnap.exists) {
      tx.update(statsRef, {
        totalPoints: FieldValue.increment(awardedPoints),
        correctCount: FieldValue.increment(isCorrect ? 1 : 0),
        answeredCount: FieldValue.increment(1),
        updatedAt: receivedAt,
      });
    } else {
      tx.set(statsRef, {
        totalPoints: awardedPoints,
        correctCount: isCorrect ? 1 : 0,
        answeredCount: 1,
        teamNumber,
        updatedAt: receivedAt,
      });
    }

    return {
      accepted: true,
      receiptId: input.requestId,
      receivedAt: receivedAt.toDate().toISOString(),
      selectedOptionId: input.selectedOptionId,
    };
  });
}
