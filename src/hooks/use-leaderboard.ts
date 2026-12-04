"use client";

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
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

function mapBoardRow(d: Record<string, unknown>): PublicBoardSnapshot {
  return {
    quizId: d.quiz_id as string,
    title: (d.title as string) || "Live Quiz Leaderboard",
    mode: (d.mode as LeaderboardMode) ?? "hidden",
    rankingMode: (d.ranking_mode as RankingMode) ?? "average",
    publishedRevision: (d.published_revision as number) ?? 0,
    updatedAtMs:
      typeof d.updated_at === "string"
        ? Date.parse(d.updated_at) || null
        : null,
    individuals: (d.individuals as IndividualRankRow[]) ?? [],
    teams: (d.teams as TeamRankRow[]) ?? [],
  };
}

export function useLeaderboard(runId: string) {
  const [board, setBoard] = useState<PublicBoardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) return;

    let cancelled = false;
    let realtimeSubscribed = false;
    let latestMode: LeaderboardMode | null = null;
    let lastFetchMs = 0;
    const supabase = getSupabaseClient();

    const fetchBoard = async () => {
      lastFetchMs = Date.now();
      const { data, error: bErr } = await supabase
        .from("quiz_public_boards")
        .select("*")
        .eq("run_id", runId)
        .maybeSingle();

      if (cancelled) return;
      if (bErr) {
        setBoard(null);
        setError("Connection interrupted. Reconnecting...");
        setLoading(false);
        return;
      }

      if (!data || data.mode === "hidden") {
        latestMode = "hidden";
        setBoard(null);
        setHidden(true);
        setError(null);
        setLoading(false);
        return;
      }

      const mapped = mapBoardRow(data as Record<string, unknown>);
      latestMode = mapped.mode;
      setHidden(false);
      setBoard(mapped);
      setError(null);
      setLoading(false);
    };

    void fetchBoard();

    const channel = supabase
      .channel(`quiz_board:${runId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "quiz_public_boards",
          filter: `run_id=eq.${runId}`,
        },
        (payload) => {
          if (cancelled) return;
          if (payload.eventType === "DELETE") {
            latestMode = "hidden";
            setBoard(null);
            setHidden(true);
          } else if (payload.new) {
            const mapped = mapBoardRow(payload.new as Record<string, unknown>);
            latestMode = mapped.mode;
            if (mapped.mode === "hidden") {
              setBoard(null);
              setHidden(true);
            } else {
              setHidden(false);
              setBoard(mapped);
            }
          }
          setError(null);
          setLoading(false);
        },
      )
      // Also watch quiz_views.leaderboard_mode so hiding the board clears
      // displayed rows immediately even when RLS blocks hidden board rows.
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "quiz_views",
          filter: `run_id=eq.${runId}`,
        },
        (payload) => {
          if (cancelled || !payload.new) return;
          const mode = (payload.new as Record<string, unknown>)
            .leaderboard_mode as LeaderboardMode | undefined;
          if (mode === "hidden") {
            latestMode = "hidden";
            setBoard(null);
            setHidden(true);
          } else if (mode === "live" || mode === "final") {
            latestMode = mode;
            void fetchBoard();
          }
        },
      )
      .subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") {
          realtimeSubscribed = true;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          realtimeSubscribed = false;
        }
      });

    const poll = setInterval(() => {
      if (document.visibilityState !== "visible" || latestMode === "final") {
        return;
      }
      const minInterval = realtimeSubscribed ? 30_000 : 8_000;
      if (Date.now() - lastFetchMs >= minInterval) {
        void fetchBoard();
      }
    }, 8_000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [runId]);

  return { board, loading, hidden, error };
}
