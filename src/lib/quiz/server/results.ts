import "server-only";
import { adminDb } from "@/lib/firebase-admin";
import { rankIndividuals, type RosterStudentStat } from "@/lib/quiz/ranking";
import {
  quizSettingsSchema,
  type OptionId,
  type RunState,
} from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";

export interface StudentQuestionBreakdown {
  questionNumber: number;
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  selectedOptionId: OptionId | null;
  correctOptionId: OptionId;
  isCorrect: boolean;
  awardedPoints: number;
  basePoints?: number;
  timeBonus?: number;
  responseTimeMs?: number | null;
  maxPoints: number;
  explanation: string | null;
}

export async function getStudentOwnResults(
  quizId: string,
  runId: string,
  uid: string,
) {
  const quizRef = adminDb.collection("quizzes").doc(quizId);
  const runRef = quizRef.collection("runs").doc(runId);

  const [quizSnap, runSnap, studentSnap] = await Promise.all([
    quizRef.get(),
    runRef.get(),
    runRef.collection("students").doc(uid).get(),
  ]);

  if (!quizSnap.exists || !runSnap.exists) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }
  if (!studentSnap.exists || studentSnap.data()!.status !== "active") {
    throw new AppError("FORBIDDEN", "Not enrolled in this quiz run");
  }

  const runData = runSnap.data()!;
  const state = runData.state as RunState;
  const settings = quizSettingsSchema.parse(
    runData.settingsSnapshot ?? quizSnap.data()!.settings ?? {},
  );

  const allowAfterClose = settings.showCorrectness === "after_close";
  const selfPacedStudentDone =
    settings.pacingMode === "self_paced" &&
    Boolean(studentSnap.data()!.completedAt);
  if (state !== "ended" && !allowAfterClose) {
    throw new AppError(
      "QUIZ_CLOSED",
      "Results will be available after the host ends the quiz.",
    );
  }
  if (
    state !== "ended" &&
    settings.pacingMode === "self_paced" &&
    !selfPacedStudentDone
  ) {
    throw new AppError(
      "QUIZ_CLOSED",
      "Complete all questions to view your results.",
    );
  }

  const versionId = runData.versionId as string;
  const versionRef = quizRef.collection("versions").doc(versionId);

  const [versionSnap, roundsSnap, allStudentsSnap, allStatsSnap] =
    await Promise.all([
      versionRef.get(),
      runRef.collection("rounds").orderBy("index", "asc").get(),
      runRef.collection("students").get(),
      runRef.collection("studentStats").get(),
    ]);

  const orderedIds =
    (versionSnap.data()?.orderedQuestionIds as string[]) ?? [];

  // Only expose rounds that are closed (or all rounds when run has ended or self-paced student completed)
  const showAllRounds =
    state === "ended" || (allowAfterClose && selfPacedStudentDone);
  const visibleRounds = roundsSnap.docs.filter((r) => {
    const rd = r.data();
    return showAllRounds || rd.status === "closed";
  });

  if (!showAllRounds && visibleRounds.length === 0) {
    throw new AppError(
      "QUIZ_CLOSED",
      "No closed rounds yet to display results.",
    );
  }

  const [questionSnaps, answerSnaps] = await Promise.all([
    Promise.all(
      orderedIds.map((qId) => versionRef.collection("questions").doc(qId).get()),
    ),
    Promise.all(
      visibleRounds.map((r) => r.ref.collection("answers").doc(uid).get()),
    ),
  ]);

  const answerByRoundIndex = new Map<number, FirebaseFirestore.DocumentData>();
  for (let i = 0; i < visibleRounds.length; i++) {
    const idx = visibleRounds[i].data().index as number;
    const ans = answerSnaps[i];
    if (ans.exists) {
      answerByRoundIndex.set(idx, ans.data()!);
    }
  }

  let totalPoints = 0;
  let correctCount = 0;
  let answeredCount = 0;
  const breakdown: StudentQuestionBreakdown[] = [];

  for (let idx = 0; idx < questionSnaps.length; idx++) {
    const qSnap = questionSnaps[idx];
    if (!qSnap.exists) continue;
    const q = qSnap.data()!;
    const roundExistsAndVisible = visibleRounds.some(
      (r) => (r.data().index as number) === idx,
    );
    if (!roundExistsAndVisible && !showAllRounds) continue;

    const ans = answerByRoundIndex.get(idx);
    const selectedOptionId = ans ? (ans.selectedOptionId as OptionId) : null;
    const isCorrect = ans ? ans.isCorrect === true : false;
    const awardedPoints = ans ? (ans.awardedPoints as number) ?? 0 : 0;
    const basePoints =
      ans && typeof ans.basePoints === "number"
        ? (ans.basePoints as number)
        : undefined;
    const timeBonus =
      ans && typeof ans.timeBonus === "number"
        ? (ans.timeBonus as number)
        : undefined;
    const responseTimeMs =
      ans && typeof ans.responseTimeMs === "number"
        ? (ans.responseTimeMs as number)
        : null;

    if (ans) {
      answeredCount++;
      if (isCorrect) correctCount++;
      totalPoints += awardedPoints;
    }

    breakdown.push({
      questionNumber: idx + 1,
      prompt: q.prompt as string,
      options: q.options as Array<{ id: OptionId; text: string }>,
      selectedOptionId,
      correctOptionId: q.correctOptionId as OptionId,
      isCorrect,
      awardedPoints,
      basePoints,
      timeBonus,
      responseTimeMs,
      maxPoints: (q.points as number) ?? 100,
      explanation: (q.explanation as string | null) ?? null,
    });
  }

  const totalQuestions = showAllRounds ? orderedIds.length : visibleRounds.length;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  // Compute student's own rank only if leaderboard is visible or quiz ended with revealed board
  let rank: number | null = null;
  if (runData.leaderboardMode !== "hidden") {
    const statsMap = new Map<
      string,
      { totalPoints: number; correctCount: number; answeredCount: number }
    >();
    for (const s of allStatsSnap.docs) {
      const sd = s.data();
      statsMap.set(s.id, {
        totalPoints: (sd.totalPoints as number) ?? 0,
        correctCount: (sd.correctCount as number) ?? 0,
        answeredCount: (sd.answeredCount as number) ?? 0,
      });
    }
    const roster: RosterStudentStat[] = [];
    for (const d of allStudentsSnap.docs) {
      const s = d.data();
      if (s.status !== "active") continue;
      const st = statsMap.get(d.id) ?? {
        totalPoints: 0,
        correctCount: 0,
        answeredCount: 0,
      };
      roster.push({
        publicStudentId: s.publicStudentId as string,
        displayName: s.displayName as string,
        teamNumber: s.teamNumber as number,
        totalPoints: st.totalPoints,
        correctCount: st.correctCount,
        answeredCount: st.answeredCount,
      });
    }
    const ranked = rankIndividuals(roster, settings.teamNames);
    const myPubId = studentSnap.data()!.publicStudentId as string;
    rank = ranked.find((r) => r.publicStudentId === myPubId)?.rank ?? null;
  }

  return {
    quizTitle: quizSnap.data()!.title as string,
    student: {
      displayName: studentSnap.data()!.displayName as string,
      teamNumber: studentSnap.data()!.teamNumber as number,
      publicStudentId: studentSnap.data()!.publicStudentId as string,
    },
    totalPoints,
    correctCount,
    answeredCount,
    unansweredCount,
    rank,
    breakdown,
  };
}
