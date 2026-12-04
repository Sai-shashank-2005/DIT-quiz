"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { AppHeader } from "@/components/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { StudentQuestionBreakdown } from "@/lib/quiz/server/results";

interface ResultsPayload {
  quizTitle: string;
  student: {
    displayName: string;
    teamNumber: number;
    publicStudentId: string;
  };
  totalPoints: number;
  correctCount: number;
  answeredCount: number;
  unansweredCount: number;
  rank: number | null;
  breakdown: StudentQuestionBreakdown[];
}

export default function PersonalResultsPage() {
  const params = useParams<{ quizId: string; runId: string }>();
  const { getIdToken, loading: authLoading } = useAuth(params.runId);
  const [results, setResults] = useState<ResultsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;

    let active = true;
    (async () => {
      try {
        const token = await getIdToken();
        const headers: Record<string, string> = {};
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch(
          `/api/quiz/${params.quizId}/${params.runId}/results`,
          {
            headers,
            cache: "no-store",
          },
        );
        const data = (await res.json()) as ResultsPayload & {
          error?: { message?: string };
        };
        if (!res.ok) {
          throw new Error(data.error?.message || "Results not available yet");
        }
        if (active) setResults(data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load results",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [authLoading, getIdToken, params.quizId, params.runId]);

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title="My Quiz Results"
        subtitle={results?.quizTitle || "Score Report"}
        backLabel="Play"
        backHref={`/play/${params.quizId}/${params.runId}`}
      />

      <main className="flex-1 p-5 max-w-2xl mx-auto w-full space-y-6">
        {loading ? (
          <p className="text-center py-16 text-sm text-muted-foreground">
            Loading your results...
          </p>
        ) : error || !results ? (
          <Card>
            <CardContent className="py-10 text-center space-y-3">
              <p className="text-sm text-muted-foreground">
                {error || "Results are not available yet."}
              </p>
              <Link href={`/play/${params.quizId}/${params.runId}`}>
                <Button variant="outline" className="cursor-pointer">
                  Back to Quiz
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <CardTitle className="text-xl">
                      {results.student.displayName}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Team {results.student.teamNumber}
                    </p>
                  </div>
                  {results.rank !== null && (
                    <Badge className="text-sm px-3 py-1">
                      Rank #{results.rank}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-2xl font-bold font-mono text-primary">
                    {results.totalPoints}
                  </p>
                  <p className="text-xs text-muted-foreground">Total Points</p>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50">
                  <p className="text-2xl font-bold font-mono text-emerald-700">
                    {results.correctCount}
                  </p>
                  <p className="text-xs text-emerald-700">Correct</p>
                </div>
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-2xl font-bold font-mono">
                    {results.answeredCount}
                  </p>
                  <p className="text-xs text-muted-foreground">Answered</p>
                </div>
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-2xl font-bold font-mono">
                    {results.unansweredCount}
                  </p>
                  <p className="text-xs text-muted-foreground">Unanswered</p>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-3">
              <h2 className="text-base font-semibold">Question Breakdown</h2>
              {results.breakdown.map((q) => (
                <Card key={q.questionNumber}>
                  <CardContent className="pt-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-muted-foreground">
                        Q{q.questionNumber}
                      </span>
                      <Badge
                        variant={
                          q.isCorrect
                            ? "default"
                            : q.selectedOptionId
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {q.isCorrect
                          ? q.basePoints !== undefined &&
                            q.timeBonus !== undefined
                            ? `+${q.awardedPoints} pts (${q.basePoints} + ${q.timeBonus} speed)`
                            : `+${q.awardedPoints} pts`
                          : q.selectedOptionId
                            ? "0 pts (Wrong)"
                            : "0 pts (Unanswered)"}
                      </Badge>
                    </div>
                    <p className="font-medium text-sm">{q.prompt}</p>
                    <p className="text-xs text-muted-foreground">
                      Your answer:{" "}
                      <strong>{q.selectedOptionId ?? "None"}</strong> · Correct
                      answer: <strong>{q.correctOptionId}</strong>
                      {typeof q.responseTimeMs === "number" && (
                        <span>
                          {" "}
                          · Answered in {(q.responseTimeMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </p>
                    {q.explanation && (
                      <p className="text-xs bg-muted/40 p-2 rounded-md">
                        {q.explanation}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
