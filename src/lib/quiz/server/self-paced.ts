import "server-only";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { quizSettingsSchema, type OptionId } from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";

export interface SanitizedSelfPacedQuestion {
  roundId: string;
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  index: number;
  points: number;
  opensAtMs: number;
  closesAtMs: number;
  revision: number;
}

export interface SelfPacedStatePayload {
  completed: boolean;
  question: SanitizedSelfPacedQuestion | null;
  currentStepIndex: number;
}

export function buildSelfPacedRoundId(questionId: string): string {
  return `sp_${questionId}`;
}

export function shuffleQuestionIds(ids: readonly string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function buildSanitizedQuestion(
  questionId: string,
  qData: FirebaseFirestore.DocumentData,
  stepIndex: number,
  opensAtMs: number,
  closesAtMs: number,
  revision: number,
  defaultPoints: number,
): SanitizedSelfPacedQuestion {
  return {
    roundId: buildSelfPacedRoundId(questionId),
    prompt: qData.prompt as string,
    options: (qData.options as Array<{ id: OptionId; text: string }>) ?? [],
    index: stepIndex,
    points: (qData.points as number) ?? defaultPoints,
    opensAtMs,
    closesAtMs,
    revision,
  };
}

/**
 * Resolve or initialize the student's current shuffled question in self_paced mode.
 * If the student's active timer has expired, automatically advances to the next
 * shuffled question (or marks them completed).
 */
export async function getOrAdvanceSelfPacedQuestion(
  quizId: string,
  runId: string,
  uid: string,
): Promise<SelfPacedStatePayload> {
  const quizRef = adminDb.collection("quizzes").doc(quizId);
  const runRef = quizRef.collection("runs").doc(runId);
  const studentRef = runRef.collection("students").doc(uid);

  return adminDb.runTransaction(async (tx) => {
    const [runSnap, studentSnap] = await Promise.all([
      tx.get(runRef),
      tx.get(studentRef),
    ]);

    if (!runSnap.exists) {
      throw new AppError("NOT_FOUND", "Quiz run not found");
    }
    if (!studentSnap.exists || studentSnap.data()!.status !== "active") {
      throw new AppError("FORBIDDEN", "Not enrolled in this quiz session");
    }

    const runData = runSnap.data()!;
    const studentData = studentSnap.data()!;
    const settings = quizSettingsSchema.parse(runData.settingsSnapshot ?? {});

    if (runData.state !== "question_open") {
      return {
        completed: Boolean(studentData.completedAt),
        question: null,
        currentStepIndex:
          typeof studentData.currentStepIndex === "number"
            ? studentData.currentStepIndex
            : 0,
      };
    }

    const versionId = runData.versionId as string;
    const versionRef = quizRef.collection("versions").doc(versionId);
    const versionSnap = await tx.get(versionRef);
    const orderedIds =
      (versionSnap.data()?.orderedQuestionIds as string[]) ?? [];

    if (orderedIds.length === 0) {
      throw new AppError("NOT_FOUND", "Published version has no questions");
    }

    let questionOrder = Array.isArray(studentData.questionOrder)
      ? (studentData.questionOrder as string[])
      : null;
    let needsOrderSave = false;
    if (!questionOrder || questionOrder.length !== orderedIds.length) {
      questionOrder = shuffleQuestionIds(orderedIds);
      needsOrderSave = true;
    }

    const currentStep =
      typeof studentData.currentStepIndex === "number"
        ? studentData.currentStepIndex
        : 0;

    if (studentData.completedAt || currentStep >= questionOrder.length) {
      return {
        completed: true,
        question: null,
        currentStepIndex: questionOrder.length,
      };
    }

    const now = Timestamp.now();
    const nowMs = now.toMillis();
    const revision = (runData.revision as number) ?? 0;

    const existingOpensAt =
      studentData.currentStepOpensAt instanceof Timestamp
        ? studentData.currentStepOpensAt.toMillis()
        : null;
    const existingClosesAt =
      studentData.currentStepClosesAt instanceof Timestamp
        ? studentData.currentStepClosesAt.toMillis()
        : null;

    // First entry into active quiz: start timer for step 0
    if (existingOpensAt === null || existingClosesAt === null) {
      const qId = questionOrder[currentStep];
      const qSnap = await tx.get(versionRef.collection("questions").doc(qId));
      if (!qSnap.exists) {
        throw new AppError("NOT_FOUND", "Question document missing");
      }
      const qData = qSnap.data()!;
      const durationSec =
        (qData.durationSec as number) ?? settings.defaultDurationSec;
      const opensAt = now;
      const closesAt = Timestamp.fromMillis(nowMs + durationSec * 1000);

      tx.update(studentRef, {
        questionOrder,
        currentStepIndex: currentStep,
        currentStepOpensAt: opensAt,
        currentStepClosesAt: closesAt,
      });

      return {
        completed: false,
        currentStepIndex: currentStep,
        question: buildSanitizedQuestion(
          qId,
          qData,
          currentStep,
          opensAt.toMillis(),
          closesAt.toMillis(),
          revision,
          settings.defaultPoints,
        ),
      };
    }

    // Expired while away/refreshing -> auto-advance to next question
    if (nowMs >= existingClosesAt) {
      const nextStep = currentStep + 1;
      if (nextStep >= questionOrder.length) {
        tx.update(studentRef, {
          ...(needsOrderSave ? { questionOrder } : {}),
          currentStepIndex: nextStep,
          currentStepOpensAt: null,
          currentStepClosesAt: null,
          completedAt: now,
        });
        return {
          completed: true,
          question: null,
          currentStepIndex: nextStep,
        };
      }

      const nextQId = questionOrder[nextStep];
      const nextQSnap = await tx.get(
        versionRef.collection("questions").doc(nextQId),
      );
      if (!nextQSnap.exists) {
        throw new AppError("NOT_FOUND", "Next question document missing");
      }
      const nextQData = nextQSnap.data()!;
      const durationSec =
        (nextQData.durationSec as number) ?? settings.defaultDurationSec;
      const opensAt = now;
      const closesAt = Timestamp.fromMillis(nowMs + durationSec * 1000);

      tx.update(studentRef, {
        ...(needsOrderSave ? { questionOrder } : {}),
        currentStepIndex: nextStep,
        currentStepOpensAt: opensAt,
        currentStepClosesAt: closesAt,
      });

      return {
        completed: false,
        currentStepIndex: nextStep,
        question: buildSanitizedQuestion(
          nextQId,
          nextQData,
          nextStep,
          opensAt.toMillis(),
          closesAt.toMillis(),
          revision,
          settings.defaultPoints,
        ),
      };
    }

    // Still within current step's timer
    const qId = questionOrder[currentStep];
    const qSnap = await tx.get(versionRef.collection("questions").doc(qId));
    if (!qSnap.exists) {
      throw new AppError("NOT_FOUND", "Question document missing");
    }

    if (needsOrderSave) {
      tx.update(studentRef, { questionOrder });
    }

    return {
      completed: false,
      currentStepIndex: currentStep,
      question: buildSanitizedQuestion(
        qId,
        qSnap.data()!,
        currentStep,
        existingOpensAt,
        existingClosesAt,
        revision,
        settings.defaultPoints,
      ),
    };
  });
}

/**
 * Advance a self_paced student when their current question's maximum time t expires.
 */
export async function advanceExpiredSelfPacedQuestion(
  quizId: string,
  runId: string,
  uid: string,
  roundId: string,
): Promise<SelfPacedStatePayload> {
  const quizRef = adminDb.collection("quizzes").doc(quizId);
  const runRef = quizRef.collection("runs").doc(runId);
  const studentRef = runRef.collection("students").doc(uid);

  return adminDb.runTransaction(async (tx) => {
    const [runSnap, studentSnap] = await Promise.all([
      tx.get(runRef),
      tx.get(studentRef),
    ]);

    if (!runSnap.exists) {
      throw new AppError("NOT_FOUND", "Quiz run not found");
    }
    if (!studentSnap.exists || studentSnap.data()!.status !== "active") {
      throw new AppError("FORBIDDEN", "Not enrolled in this quiz session");
    }

    const runData = runSnap.data()!;
    const settings = quizSettingsSchema.parse(runData.settingsSnapshot ?? {});
    if (settings.pacingMode !== "self_paced") {
      throw new AppError(
        "CONFLICT",
        "Auto-advance is only enabled for self-paced quizzes",
      );
    }
    if (runData.state !== "question_open") {
      throw new AppError("QUIZ_CLOSED", "Quiz run is not currently active");
    }

    const studentData = studentSnap.data()!;
    const versionId = runData.versionId as string;
    const versionRef = quizRef.collection("versions").doc(versionId);
    const questionOrder = (studentData.questionOrder as string[]) ?? [];
    const currentStep =
      typeof studentData.currentStepIndex === "number"
        ? studentData.currentStepIndex
        : 0;

    if (studentData.completedAt || currentStep >= questionOrder.length) {
      return {
        completed: true,
        question: null,
        currentStepIndex: questionOrder.length,
      };
    }

    const currentQId = questionOrder[currentStep];
    const currentRoundId = buildSelfPacedRoundId(currentQId);
    const revision = (runData.revision as number) ?? 0;

    // Idempotent guard: if student already moved past `roundId`, return current active question
    if (currentRoundId !== roundId) {
      const activeQSnap = await tx.get(
        versionRef.collection("questions").doc(currentQId),
      );
      if (!activeQSnap.exists) {
        throw new AppError("NOT_FOUND", "Question document missing");
      }
      const opensAtMs =
        studentData.currentStepOpensAt instanceof Timestamp
          ? studentData.currentStepOpensAt.toMillis()
          : Date.now();
      const closesAtMs =
        studentData.currentStepClosesAt instanceof Timestamp
          ? studentData.currentStepClosesAt.toMillis()
          : Date.now();
      return {
        completed: false,
        currentStepIndex: currentStep,
        question: buildSanitizedQuestion(
          currentQId,
          activeQSnap.data()!,
          currentStep,
          opensAtMs,
          closesAtMs,
          revision,
          settings.defaultPoints,
        ),
      };
    }

    const now = Timestamp.now();
    const nowMs = now.toMillis();
    const closesAtMs =
      studentData.currentStepClosesAt instanceof Timestamp
        ? studentData.currentStepClosesAt.toMillis()
        : 0;

    if (nowMs < closesAtMs) {
      throw new AppError("CONFLICT", "Question timer has not expired yet");
    }

    const nextStep = currentStep + 1;
    if (nextStep >= questionOrder.length) {
      tx.update(studentRef, {
        currentStepIndex: nextStep,
        currentStepOpensAt: null,
        currentStepClosesAt: null,
        completedAt: now,
      });
      return {
        completed: true,
        question: null,
        currentStepIndex: nextStep,
      };
    }

    const nextQId = questionOrder[nextStep];
    const nextQSnap = await tx.get(
      versionRef.collection("questions").doc(nextQId),
    );
    if (!nextQSnap.exists) {
      throw new AppError("NOT_FOUND", "Next question document missing");
    }

    const nextQData = nextQSnap.data()!;
    const durationSec =
      (nextQData.durationSec as number) ?? settings.defaultDurationSec;
    const opensAt = now;
    const closesAt = Timestamp.fromMillis(nowMs + durationSec * 1000);

    tx.update(studentRef, {
      currentStepIndex: nextStep,
      currentStepOpensAt: opensAt,
      currentStepClosesAt: closesAt,
    });

    return {
      completed: false,
      currentStepIndex: nextStep,
      question: buildSanitizedQuestion(
        nextQId,
        nextQData,
        nextStep,
        opensAt.toMillis(),
        closesAt.toMillis(),
        revision,
        settings.defaultPoints,
      ),
    };
  });
}
