import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import {
  rankIndividuals,
  rankTeams,
  type RosterStudentStat,
} from "@/lib/quiz/ranking";
import { quizSettingsSchema, type LeaderboardMode } from "@/lib/quiz/schemas";

/**
 * Reconcile studentStats against canonical immutable answers across all rounds.
 * Used when finalizing a quiz run so totals are guaranteed accurate.
 */
export async function reconcileStudentStatsFromAnswers(
  quizId: string,
  runId: string,
): Promise<Map<string, { totalPoints: number; correctCount: number; answeredCount: number }>> {
  const runRef = adminDb
    .collection("quizzes")
    .doc(quizId)
    .collection("runs")
    .doc(runId);

  const [roundsSnap, studentsSnap, statsSnap] = await Promise.all([
    runRef.collection("rounds").get(),
    runRef.collection("students").get(),
    runRef.collection("studentStats").get(),
  ]);

  const totals = new Map<
    string,
    { totalPoints: number; correctCount: number; answeredCount: number }
  >();

  for (const doc of studentsSnap.docs) {
    totals.set(doc.id, { totalPoints: 0, correctCount: 0, answeredCount: 0 });
  }

  const answerSnaps = await Promise.all(
    roundsSnap.docs.map((r) => r.ref.collection("answers").get()),
  );

  for (const ansSnap of answerSnaps) {
    for (const ansDoc of ansSnap.docs) {
      const a = ansDoc.data();
      const uid = (a.studentUid as string) || ansDoc.id;
      const entry = totals.get(uid) ?? {
        totalPoints: 0,
        correctCount: 0,
        answeredCount: 0,
      };
      entry.totalPoints += (a.awardedPoints as number) ?? 0;
      entry.correctCount += a.isCorrect === true ? 1 : 0;
      entry.answeredCount += 1;
      totals.set(uid, entry);
    }
  }

  const batch = adminDb.batch();
  let updates = 0;
  const existingStats = new Map<string, FirebaseFirestore.DocumentData>();
  for (const s of statsSnap.docs) {
    existingStats.set(s.id, s.data());
  }

  for (const [uid, canonical] of totals.entries()) {
    const prev = existingStats.get(uid);
    if (
      !prev ||
      prev.totalPoints !== canonical.totalPoints ||
      prev.correctCount !== canonical.correctCount ||
      prev.answeredCount !== canonical.answeredCount
    ) {
      batch.set(
        runRef.collection("studentStats").doc(uid),
        {
          totalPoints: canonical.totalPoints,
          correctCount: canonical.correctCount,
          answeredCount: canonical.answeredCount,
          teamNumber:
            studentsSnap.docs.find((d) => d.id === uid)?.data()?.teamNumber ?? 1,
          updatedAt: Timestamp.now(),
        },
        { merge: true },
      );
      updates++;
    }
  }

  if (updates > 0) {
    await batch.commit();
  }

  return totals;
}

export async function publishLeaderboardSnapshot(options: {
  quizId: string;
  runId: string;
  expectedRevision: number;
  expectedMode: LeaderboardMode;
  reconcile?: boolean;
}): Promise<{ published: boolean; stale: boolean }> {
  const { quizId, runId, expectedRevision, expectedMode, reconcile } = options;
  const quizRef = adminDb.collection("quizzes").doc(quizId);
  const runRef = quizRef.collection("runs").doc(runId);
  const boardRef = adminDb.collection("quizPublicBoards").doc(runId);

  if (expectedMode === "hidden") {
    return adminDb.runTransaction(async (tx) => {
      const runSnap = await tx.get(runRef);
      if (!runSnap.exists) return { published: false, stale: true };
      const runData = runSnap.data()!;
      if (
        (runData.revision as number) !== expectedRevision ||
        (runData.leaderboardMode as LeaderboardMode) !== "hidden"
      ) {
        return { published: false, stale: true };
      }
      const nextPubRev = ((runData.publicationRevision as number) ?? 0) + 1;
      tx.set(
        boardRef,
        {
          quizId,
          mode: "hidden",
          publishedRevision: nextPubRev,
          updatedAt: Timestamp.now(),
          individuals: [],
          teams: [],
        },
        { merge: true },
      );
      tx.update(runRef, { publicationRevision: nextPubRev });
      return { published: true, stale: false };
    });
  }

  const canonicalTotals = reconcile
    ? await reconcileStudentStatsFromAnswers(quizId, runId)
    : null;

  const [quizSnap, studentsSnap, statsSnap] = await Promise.all([
    quizRef.get(),
    runRef.collection("students").get(),
    runRef.collection("studentStats").get(),
  ]);

  const statsMap = new Map<
    string,
    { totalPoints: number; correctCount: number; answeredCount: number }
  >();
  for (const s of statsSnap.docs) {
    const d = s.data();
    statsMap.set(s.id, {
      totalPoints: (d.totalPoints as number) ?? 0,
      correctCount: (d.correctCount as number) ?? 0,
      answeredCount: (d.answeredCount as number) ?? 0,
    });
  }

  const rosterStats: RosterStudentStat[] = [];
  for (const doc of studentsSnap.docs) {
    const s = doc.data();
    if (s.status !== "active") continue;
    const st = canonicalTotals?.get(doc.id) ?? statsMap.get(doc.id) ?? {
      totalPoints: 0,
      correctCount: 0,
      answeredCount: 0,
    };
    rosterStats.push({
      publicStudentId: s.publicStudentId as string,
      displayName: s.displayName as string,
      teamNumber: s.teamNumber as number,
      totalPoints: st.totalPoints,
      correctCount: st.correctCount,
      answeredCount: st.answeredCount,
    });
  }

  return adminDb.runTransaction(async (tx) => {
    const runSnap = await tx.get(runRef);
    if (!runSnap.exists) return { published: false, stale: true };
    const runData = runSnap.data()!;
    if (
      (runData.revision as number) !== expectedRevision ||
      (runData.leaderboardMode as LeaderboardMode) !== expectedMode
    ) {
      return { published: false, stale: true };
    }

    const settings = quizSettingsSchema.parse(runData.settingsSnapshot ?? {});
    const individuals = rankIndividuals(rosterStats, settings.teamNames);
    const teams = rankTeams(
      rosterStats,
      settings.rankingMode,
      settings.teamNames,
    );

    const nextPubRev = ((runData.publicationRevision as number) ?? 0) + 1;
    tx.set(
      boardRef,
      {
        quizId,
        title: (quizSnap.data()?.title as string) ?? "Live Quiz",
        mode: expectedMode,
        rankingMode: settings.rankingMode,
        publishedRevision: nextPubRev,
        updatedAt: Timestamp.now(),
        individuals,
        teams,
      },
      { merge: true },
    );
    tx.update(runRef, { publicationRevision: nextPubRev });

    return { published: true, stale: false };
  });
}
