import "server-only";
import { adminDb } from "@/lib/firebase-admin";
import { quizSettingsSchema, type OptionId } from "@/lib/quiz/schemas";
import {
  buildRunExportWorkbook,
  type ExportAnswerInfo,
  type ExportQuestionInfo,
  type ExportStudentInfo,
} from "@/lib/quiz/export-builder";
import { AppError } from "@/lib/quiz/server/http";
import { requireOwnedQuiz, serializeTimestamp } from "@/lib/quiz/server/quizzes";

export async function exportQuizRunXlsx(
  quizId: string,
  runId: string,
  ownerUid: string,
): Promise<Buffer> {
  const { ref: quizRef, data: quizData } = await requireOwnedQuiz(
    quizId,
    ownerUid,
  );
  const runRef = quizRef.collection("runs").doc(runId);
  const runSnap = await runRef.get();
  if (!runSnap.exists) {
    throw new AppError("NOT_FOUND", "Quiz run not found");
  }

  const runData = runSnap.data()!;
  const versionId = runData.versionId as string;
  const versionRef = quizRef.collection("versions").doc(versionId);
  const settings = quizSettingsSchema.parse(
    runData.settingsSnapshot ?? quizData.settings ?? {},
  );

  const [versionSnap, studentsSnap, roundsSnap] = await Promise.all([
    versionRef.get(),
    runRef.collection("students").get(),
    runRef.collection("rounds").orderBy("index", "asc").get(),
  ]);

  const orderedIds =
    (versionSnap.data()?.orderedQuestionIds as string[]) ?? [];

  const [questionSnaps, answerSnaps] = await Promise.all([
    Promise.all(
      orderedIds.map((qId) => versionRef.collection("questions").doc(qId).get()),
    ),
    Promise.all(roundsSnap.docs.map((r) => r.ref.collection("answers").get())),
  ]);

  const questions: ExportQuestionInfo[] = questionSnaps
    .filter((s) => s.exists)
    .map((s, idx) => {
      const q = s.data()!;
      return {
        id: s.id,
        order: (q.order as number) ?? idx,
        prompt: q.prompt as string,
        correctOptionId: q.correctOptionId as OptionId,
        points: (q.points as number) ?? 100,
      };
    });

  const students: ExportStudentInfo[] = studentsSnap.docs.map((d) => {
    const s = d.data();
    return {
      uid: d.id,
      publicStudentId: s.publicStudentId as string,
      displayName: s.displayName as string,
      teamNumber: s.teamNumber as number,
      status: s.status as "active" | "removed",
    };
  });

  const answers: ExportAnswerInfo[] = [];
  for (let i = 0; i < roundsSnap.docs.length; i++) {
    const roundIndex = roundsSnap.docs[i].data().index as number;
    for (const ansDoc of answerSnaps[i].docs) {
      const a = ansDoc.data();
      answers.push({
        roundIndex,
        studentUid: (a.studentUid as string) || ansDoc.id,
        selectedOptionId: a.selectedOptionId as OptionId,
        isCorrect: a.isCorrect === true,
        awardedPoints: (a.awardedPoints as number) ?? 0,
      });
    }
  }

  return buildRunExportWorkbook({
    quizTitle: quizData.title as string,
    runId,
    versionId,
    rankingMode: settings.rankingMode,
    teamNames: settings.teamNames,
    startedAt: runData.startedAt ? serializeTimestamp(runData.startedAt) : null,
    endedAt: runData.endedAt ? serializeTimestamp(runData.endedAt) : null,
    students,
    questions,
    answers,
  });
}
