"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type {
  LeaderboardMode,
  OptionId,
  PacingMode,
  RunState,
  ScoringMode,
} from "@/lib/quiz/schemas";

export interface QuizViewState {
  quizId: string;
  title: string;
  state: RunState;
  revision: number;
  questionIndex: number;
  questionCount: number;
  opensAtMs: number | null;
  closesAtMs: number | null;
  activeRoundId: string | null;
  leaderboardMode: LeaderboardMode;
  showCorrectness: "after_close" | "after_end";
  pacingMode: PacingMode;
  scoringMode: ScoringMode;
  teamNames: Record<string, string>;
}

export interface SanitizedQuestion {
  roundId: string;
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  index: number;
  points: number;
  opensAtMs: number;
  closesAtMs: number;
  revision: number;
}

function toMs(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number") return val;
  return null;
}

export function useQuizControl(runId: string, enabled: boolean) {
  const [view, setView] = useState<QuizViewState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId || !enabled) return;

    const ref = doc(db, "quizViews", runId);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setView(null);
          setLoading(false);
          return;
        }
        const d = snap.data();
        setView({
          quizId: d.quizId as string,
          title: d.title as string,
          state: d.state as RunState,
          revision: (d.revision as number) ?? 0,
          questionIndex: (d.questionIndex as number) ?? -1,
          questionCount: (d.questionCount as number) ?? 0,
          opensAtMs: toMs(d.opensAt),
          closesAtMs: toMs(d.closesAt),
          activeRoundId: (d.activeRoundId as string | null) ?? null,
          leaderboardMode: (d.leaderboardMode as LeaderboardMode) ?? "hidden",
          showCorrectness:
            (d.showCorrectness as "after_close" | "after_end") ?? "after_end",
          pacingMode:
            d.pacingMode === "host_paced" || (!d.pacingMode && d.activeRoundId)
              ? "host_paced"
              : "self_paced",
          scoringMode:
            d.scoringMode === "fixed" ? "fixed" : "time_weighted",
          teamNames: (d.teamNames as Record<string, string>) ?? {},
        });
        setError(null);
        setLoading(false);
      },
      () => {
        setError("Connection interrupted. Reconnecting...");
        setLoading(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [runId, enabled]);

  return { view, loading, error };
}

export function useCurrentQuestion(
  runId: string,
  state: RunState | undefined,
  enabled: boolean,
) {
  const [rawQuestion, setRawQuestion] = useState<SanitizedQuestion | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isQuestionOpen = Boolean(runId && enabled && state === "question_open");

  useEffect(() => {
    if (!isQuestionOpen) {
      return;
    }

    const ref = doc(db, "quizViews", runId, "current", "question");
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setRawQuestion(null);
          return;
        }
        const d = snap.data();
        setRawQuestion({
          roundId: d.roundId as string,
          prompt: d.prompt as string,
          options: d.options as Array<{ id: OptionId; text: string }>,
          index: d.index as number,
          points: d.points as number,
          opensAtMs: toMs(d.opensAt) ?? Date.now(),
          closesAtMs: toMs(d.closesAt) ?? Date.now(),
          revision: (d.revision as number) ?? 0,
        });
        setError(null);
      },
      () => {
        setRawQuestion(null);
        setError("Waiting for question sync...");
      },
    );

    return () => {
      unsubscribe();
    };
  }, [runId, isQuestionOpen]);

  return {
    question: isQuestionOpen ? rawQuestion : null,
    error: isQuestionOpen ? error : null,
  };
}
