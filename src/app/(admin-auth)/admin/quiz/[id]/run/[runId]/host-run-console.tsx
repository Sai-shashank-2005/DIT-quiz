"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCountdown } from "@/hooks/use-server-clock";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  TEAM_NUMBERS,
  type ControlAction,
  type LeaderboardMode,
  type OptionId,
  type PacingMode,
  type RunState,
  type ScoringMode,
} from "@/lib/quiz/schemas";

interface RunData {
  id: string;
  quizId: string;
  versionId: string;
  state: RunState;
  revision: number;
  questionIndex: number;
  questionCount: number;
  activeRoundId: string | null;
  opensAtMs: number | null;
  closesAtMs: number | null;
  rosterLocked: boolean;
  enrolledCount: number;
  leaderboardMode: LeaderboardMode;
  adminJoinUrl: string;
  teamNames: Record<string, string>;
  rankingMode: "average" | "sum";
  pacingMode?: PacingMode;
  scoringMode?: ScoringMode;
}

interface ActiveQuestionData {
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  durationSec: number;
  points: number;
}

interface RosterStudent {
  uid: string;
  displayName: string;
  teamNumber: number;
  status: "active" | "removed";
  publicStudentId: string;
  joinedAt: string;
  currentStepIndex?: number;
  completed?: boolean;
}

interface HostRunConsoleProps {
  quizId: string;
  runId: string;
  initialRun: RunData;
  initialQuestion: ActiveQuestionData | null;
  initialSubmissionCount: number;
  initialStudents: RosterStudent[];
  initialTeamCounts: Record<string, number>;
}

export function HostRunConsole({
  quizId,
  runId,
  initialRun,
  initialQuestion,
  initialSubmissionCount,
  initialStudents,
  initialTeamCounts,
}: HostRunConsoleProps) {
  const [run, setRun] = useState<RunData>(initialRun);
  const [activeQuestion, setActiveQuestion] =
    useState<ActiveQuestionData | null>(initialQuestion);
  const [submissionCount, setSubmissionCount] = useState(
    initialSubmissionCount,
  );
  const [students, setStudents] = useState<RosterStudent[]>(initialStudents);
  const [teamCounts, setTeamCounts] =
    useState<Record<string, number>>(initialTeamCounts);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const { remainingSec, expired } = useCountdown(
    run.state === "question_open" ? run.closesAtMs : null,
  );

  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }
    refreshInFlightRef.current = true;
    try {
      const res = await fetch(`/api/admin/quizzes/${quizId}/runs/${runId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        run: RunData;
        activeQuestion: ActiveQuestionData | null;
        submissionCount: number;
        students: RosterStudent[];
        teamCounts: Record<string, number>;
      };
      setRun(data.run);
      setActiveQuestion(data.activeQuestion);
      setSubmissionCount(data.submissionCount);
      setStudents(data.students);
      setTeamCounts(data.teamCounts);
    } catch {
      // ignore transient polling failure
    } finally {
      refreshInFlightRef.current = false;
      if (refreshQueuedRef.current) {
        refreshQueuedRef.current = false;
        void refresh();
      }
    }
  }, [quizId, runId]);

  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleRealtimeRefresh = useCallback(() => {
    if (refreshTimerRef.current) {
      return;
    }
    const debounceMs = run.state === "lobby" ? 300 : 1500;
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      void refresh();
    }, debounceMs);
  }, [refresh, run.state]);

  useEffect(() => {
    if (run.state === "ended" || run.state === "cancelled") {
      return;
    }

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`host_run_signals:${runId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "quiz_run_signals",
          filter: `run_id=eq.${runId}`,
        },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .subscribe();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, 25000);

    return () => {
      clearInterval(interval);
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [refresh, run.state, runId, scheduleRealtimeRefresh]);

  async function sendControl(action: ControlAction, mode?: LeaderboardMode) {
    setBusyAction(action + (mode ?? ""));
    try {
      const res = await fetch(
        `/api/admin/quizzes/${quizId}/runs/${runId}/control`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            expectedRevision: run.revision,
            requestId: crypto.randomUUID(),
            ...(mode ? { mode } : {}),
          }),
        },
      );
      const data = (await res.json()) as {
        revision?: number;
        state?: RunState;
        leaderboardMode?: LeaderboardMode;
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Action failed");
        await refresh();
        return;
      }
      toast.success(`Updated: ${action}`);
      await refresh();
    } catch {
      toast.error("Control request failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTeamChange(uid: string, teamNumber: number) {
    try {
      const res = await fetch(
        `/api/admin/quizzes/${quizId}/runs/${runId}/roster/${uid}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teamNumber }),
        },
      );
      if (!res.ok) {
        const d = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        toast.error(d?.error?.message || "Could not update team");
        return;
      }
      toast.success("Updated student team");
      await refresh();
    } catch {
      toast.error("Could not update team");
    }
  }

  async function handleRemoveStudent(uid: string) {
    try {
      const res = await fetch(
        `/api/admin/quizzes/${quizId}/runs/${runId}/roster/${uid}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "removed" }),
        },
      );
      if (!res.ok) {
        toast.error("Could not remove student");
        return;
      }
      toast.success("Student removed");
      await refresh();
    } catch {
      toast.error("Could not remove student");
    }
  }

  const activeStudents = students.filter((s) => s.status === "active");
  const hasMoreQuestions = run.questionIndex + 1 < run.questionCount;
  const isSelfPaced = run.pacingMode === "self_paced";
  const completedCount = activeStudents.filter((s) => s.completed).length;

  return (
    <div className="space-y-6">
      {/* Status + Links */}
      <Card>
        <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="capitalize">
                {run.state.replace("_", " ")}
              </Badge>
              <Badge variant="outline" className="font-mono text-xs">
                rev {run.revision}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                Board: {run.leaderboardMode}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {isSelfPaced ? "Self-Paced (Shuffled)" : "Host-Paced"}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {run.scoringMode === "fixed"
                  ? "Fixed Points"
                  : "90% Accuracy + 10% Speed"}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {activeStudents.length} active student(s)
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {isSelfPaced
                ? `${run.questionCount} shuffled question(s) · ${completedCount} / ${activeStudents.length} completed`
                : `Question ${
                    run.questionIndex >= 0
                      ? `${run.questionIndex + 1} of ${run.questionCount}`
                      : `0 of ${run.questionCount} (Lobby)`
                  }`}{" "}
              · Team Mode:{" "}
              {run.rankingMode === "average" ? "Average" : "Sum"}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
              className="cursor-pointer"
            >
              Refresh
            </Button>
            <Link href={`/admin/quiz/${quizId}/qr?runId=${runId}`}>
              <Button variant="outline" size="sm" className="cursor-pointer">
                QR Code
              </Button>
            </Link>
            <Link
              href={`/quiz/${quizId}/leaderboard/${runId}`}
              target="_blank"
            >
              <Button variant="outline" size="sm" className="cursor-pointer">
                Open Projector Board
              </Button>
            </Link>
            <a href={`/api/admin/quizzes/${quizId}/runs/${runId}/export`}>
              <Button variant="outline" size="sm" className="cursor-pointer">
                Export Results (.xlsx)
              </Button>
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Primary Host Controls + Leaderboard Visibility */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quiz Pacing Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {run.state === "lobby" && (
                <>
                  <Button
                    onClick={() => void sendControl("start")}
                    disabled={!!busyAction || activeStudents.length === 0}
                    className="cursor-pointer"
                  >
                    {busyAction === "start"
                      ? "Starting..."
                      : isSelfPaced
                        ? "Start Self-Paced Quiz"
                        : "Start Quiz & Open Q1"}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => void sendControl("cancel")}
                    disabled={!!busyAction}
                    className="cursor-pointer"
                  >
                    Cancel Run
                  </Button>
                </>
              )}

              {run.state === "question_open" && (
                <>
                  {!isSelfPaced && (
                    <Button
                      onClick={() => void sendControl("closeQuestion")}
                      disabled={!!busyAction}
                      className="cursor-pointer"
                    >
                      {busyAction === "closeQuestion"
                        ? "Closing..."
                        : "Close Question Now"}
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    onClick={() => void sendControl("end")}
                    disabled={!!busyAction}
                    className="cursor-pointer"
                  >
                    Stop & End Quiz
                  </Button>
                </>
              )}

              {run.state === "question_closed" && (
                <>
                  {hasMoreQuestions && (
                    <Button
                      onClick={() => void sendControl("nextQuestion")}
                      disabled={!!busyAction}
                      className="cursor-pointer"
                    >
                      {busyAction === "nextQuestion"
                        ? "Opening..."
                        : `Open Question ${run.questionIndex + 2}`}
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    onClick={() => void sendControl("end")}
                    disabled={!!busyAction}
                    className="cursor-pointer"
                  >
                    End Quiz
                  </Button>
                </>
              )}
            </div>

            {run.state === "question_open" && isSelfPaced && (
              <div className="p-3 rounded-lg bg-muted/50 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Self-Paced Mode Active
                  </p>
                  <p className="text-sm font-medium">
                    Students receive shuffled questions and auto-advance on
                    submit or timer expiry.
                  </p>
                </div>
                <div className="text-right shrink-0 ml-4">
                  <p className="text-xs text-muted-foreground">Completed</p>
                  <p className="text-xl font-bold tabular-nums">
                    {completedCount} / {activeStudents.length}
                  </p>
                </div>
              </div>
            )}

            {run.state === "question_open" && !isSelfPaced && (
              <div className="p-3 rounded-lg bg-muted/50 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Server Timer Remaining
                  </p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      expired ? "text-destructive" : "text-primary"
                    }`}
                  >
                    {expired ? "0s (Expired)" : `${remainingSec}s`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Submissions</p>
                  <p className="text-xl font-bold tabular-nums">
                    {submissionCount} / {activeStudents.length}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Leaderboard Visibility (Independent of Pacing)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Hiding the leaderboard clears public board reads without stopping
              or interrupting the quiz.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={run.leaderboardMode === "hidden" ? "default" : "outline"}
                size="sm"
                onClick={() => void sendControl("setLeaderboardMode", "hidden")}
                disabled={!!busyAction || run.state === "cancelled"}
                className="cursor-pointer"
              >
                Hide Board
              </Button>
              <Button
                variant={run.leaderboardMode === "live" ? "default" : "outline"}
                size="sm"
                onClick={() => void sendControl("setLeaderboardMode", "live")}
                disabled={!!busyAction || run.state === "cancelled"}
                className="cursor-pointer"
              >
                Show Live Rankings
              </Button>
              <Button
                variant={run.leaderboardMode === "final" ? "default" : "outline"}
                size="sm"
                onClick={() => void sendControl("setLeaderboardMode", "final")}
                disabled={!!busyAction || run.state !== "ended"}
                className="cursor-pointer"
              >
                Reveal Final Board
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Current Active Question Preview for Host */}
      {activeQuestion && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Current Question ({activeQuestion.points} pts ·{" "}
              {activeQuestion.durationSec}s)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-medium">{activeQuestion.prompt}</p>
            <div className="grid sm:grid-cols-2 gap-2 text-sm">
              {activeQuestion.options.map((opt) => (
                <div key={opt.id} className="p-2.5 rounded-lg border bg-muted/20">
                  <span className="font-mono font-bold mr-2">{opt.id}.</span>
                  {opt.text}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 10-Team Count Grid */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Team Counts (Teams 1–10)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {TEAM_NUMBERS.map((num) => (
              <div
                key={num}
                className="p-2.5 rounded-lg border flex items-center justify-between text-xs"
              >
                <span className="font-medium truncate">
                  {run.teamNames[String(num)] || `Team ${num}`}
                </span>
                <Badge variant="secondary" className="font-mono">
                  {teamCounts[String(num)] ?? 0}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Roster */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Student Roster ({activeStudents.length} active)
            {run.rosterLocked && (
              <Badge variant="outline" className="ml-2 text-xs">
                Locked
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Waiting for students to scan the QR code and join the lobby...
            </p>
          ) : (
            <div className="divide-y">
              {students.map((s) => (
                <div
                  key={s.uid}
                  className="py-2.5 flex items-center justify-between gap-3 flex-wrap text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{s.displayName}</span>
                    <span className="text-xs text-muted-foreground font-mono">
                      #{s.publicStudentId.slice(0, 5)}
                    </span>
                    {s.status === "removed" && (
                      <Badge variant="destructive" className="text-xs">
                        Removed
                      </Badge>
                    )}
                    {s.status === "active" &&
                      isSelfPaced &&
                      run.state !== "lobby" && (
                        <Badge
                          variant={s.completed ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {s.completed
                            ? "Completed"
                            : `Q ${Math.min(
                                (s.currentStepIndex ?? 0) + 1,
                                run.questionCount,
                              )} / ${run.questionCount}`}
                        </Badge>
                      )}
                  </div>

                  {s.status === "active" && (
                    <div className="flex items-center gap-2">
                      <select
                        value={s.teamNumber}
                        disabled={run.rosterLocked}
                        onChange={(e) =>
                          void handleTeamChange(s.uid, Number(e.target.value))
                        }
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {TEAM_NUMBERS.map((num) => (
                          <option key={num} value={num}>
                            {run.teamNames[String(num)] || `Team ${num}`}
                          </option>
                        ))}
                      </select>
                      {!run.rosterLocked && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive text-xs cursor-pointer"
                          onClick={() => void handleRemoveStudent(s.uid)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
