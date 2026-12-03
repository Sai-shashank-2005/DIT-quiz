"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { IndividualRankRow, TeamRankRow } from "@/lib/quiz/ranking";
import type { LeaderboardMode, RankingMode } from "@/lib/quiz/schemas";

export interface PublicBoardSnapshot {
  quizId: string;
  title: string;
  mode: LeaderboardMode;
  rankingMode: RankingMode;
  publishedRevision: number;
  updatedAtMs: number | null;
  individuals: IndividualRankRow[];
  teams: TeamRankRow[];
}

export function useLeaderboard(runId: string) {
  const [board, setBoard] = useState<PublicBoardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) return;

    const ref = doc(db, "quizPublicBoards", runId);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setBoard(null);
          setHidden(true);
          setError(null);
          setLoading(false);
          return;
        }
        const d = snap.data();
        const mode = (d.mode as LeaderboardMode) ?? "hidden";
        if (mode === "hidden") {
          // Immediately clear any displayed rows when hidden
          setBoard(null);
          setHidden(true);
          setError(null);
          setLoading(false);
          return;
        }
        setHidden(false);
        setBoard({
          quizId: d.quizId as string,
          title: (d.title as string) || "Live Quiz Leaderboard",
          mode,
          rankingMode: (d.rankingMode as RankingMode) ?? "average",
          publishedRevision: (d.publishedRevision as number) ?? 0,
          updatedAtMs:
            d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : null,
          individuals: (d.individuals as IndividualRankRow[]) ?? [],
          teams: (d.teams as TeamRankRow[]) ?? [],
        });
        setError(null);
        setLoading(false);
      },
      (err) => {
        // Permission denied means board is hidden in Firestore rules -> clear state
        setBoard(null);
        if (err.code === "permission-denied") {
          setHidden(true);
          setError(null);
        } else {
          setError("Connection interrupted. Reconnecting...");
        }
        setLoading(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [runId]);

  return { board, loading, hidden, error };
}
