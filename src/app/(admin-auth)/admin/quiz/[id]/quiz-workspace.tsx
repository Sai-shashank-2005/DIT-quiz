"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QuestionImportDialog } from "@/components/admin/question-import";
import { QuestionManager } from "@/components/admin/question-manager";
import { QuizSettingsForm } from "@/components/admin/quiz-settings-form";
import type {
  DraftQuestionRecord,
  PublishedVersionSummary,
  QuizRecord,
} from "@/lib/quiz/server/quizzes";
import type { QuizSettings } from "@/lib/quiz/schemas";

interface RunSummary {
  id: string;
  versionId: string;
  state: string;
  revision: number;
  questionIndex: number;
  leaderboardMode: string;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
}

interface QuizWorkspaceProps {
  initialQuiz: QuizRecord;
  initialQuestions: DraftQuestionRecord[];
  initialVersions: PublishedVersionSummary[];
  initialRuns: RunSummary[];
}

export function QuizWorkspace({
  initialQuiz,
  initialQuestions,
  initialVersions,
  initialRuns,
}: QuizWorkspaceProps) {
  const router = useRouter();
  const [quiz, setQuiz] = useState(initialQuiz);
  const [questions, setQuestions] = useState(initialQuestions);
  const [versions, setVersions] = useState(initialVersions);
  const [runs, setRuns] = useState(initialRuns);
  const [importOpen, setImportOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [launchingRun, setLaunchingRun] = useState(false);

  async function refreshDetail() {
    const res = await fetch(`/api/admin/quizzes/${quiz.id}`);
    if (res.ok) {
      const data = (await res.json()) as {
        quiz: QuizRecord;
        draftQuestions: DraftQuestionRecord[];
        versions: PublishedVersionSummary[];
        runs: RunSummary[];
      };
      setQuiz(data.quiz);
      setQuestions(data.draftQuestions);
      setVersions(data.versions);
      setRuns(data.runs);
    }
    router.refresh();
  }

  async function handlePublish() {
    setPublishing(true);
    try {
      const res = await fetch(`/api/admin/quizzes/${quiz.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: quiz.revision }),
      });
      const data = (await res.json()) as {
        versionId?: string;
        revision?: number;
        questionCount?: number;
        error?: { message?: string };
      };
      if (!res.ok || !data.versionId) {
        toast.error(data.error?.message || "Failed to publish version");
        return;
      }
      toast.success(
        `Published immutable version (${data.questionCount ?? questions.length} questions)`,
      );
      await refreshDetail();
    } catch {
      toast.error("Failed to publish version");
    } finally {
      setPublishing(false);
    }
  }

  async function handleCreateRun() {
    if (!quiz.currentVersionId) {
      toast.error("Publish a question bank version first");
      return;
    }
    setLaunchingRun(true);
    try {
      const res = await fetch(`/api/admin/quizzes/${quiz.id}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: quiz.currentVersionId }),
      });
      const data = (await res.json()) as {
        runId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.runId) {
        toast.error(data.error?.message || "Failed to launch quiz run");
        return;
      }
      toast.success("Lobby opened! Redirecting to QR & Host Controls...");
      router.push(`/admin/quiz/${quiz.id}/run/${data.runId}`);
    } catch {
      toast.error("Failed to launch quiz run");
    } finally {
      setLaunchingRun(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold">{quiz.title}</h2>
              <Badge
                variant={quiz.status === "published" ? "default" : "secondary"}
                className="capitalize"
              >
                {quiz.status}
              </Badge>
              <Badge variant="outline" className="font-mono text-xs">
                rev {quiz.revision}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {questions.length} draft question(s) · {versions.length} published
              version(s) · {runs.length} run(s)
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(true)}
              className="cursor-pointer"
            >
              Import .xlsx
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handlePublish}
              disabled={publishing || questions.length === 0}
              className="cursor-pointer"
            >
              {publishing ? "Publishing..." : "Publish Version"}
            </Button>
            <Button
              type="button"
              onClick={handleCreateRun}
              disabled={!quiz.currentVersionId || launchingRun}
              className="cursor-pointer"
            >
              {launchingRun ? "Opening Lobby..." : "Open Live Lobby"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {runs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quiz Runs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {runs.map((run) => (
              <div
                key={run.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg border flex-wrap"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold">
                      Run {run.id.slice(0, 8)}
                    </span>
                    <Badge variant="outline" className="text-xs capitalize">
                      {run.state.replace("_", " ")}
                    </Badge>
                    <Badge variant="secondary" className="text-xs">
                      Board: {run.leaderboardMode}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Version {run.versionId.slice(0, 8)} · Created{" "}
                    {new Date(run.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/admin/quiz/${quiz.id}/qr?runId=${run.id}`}>
                    <Button size="sm" variant="outline" className="cursor-pointer">
                      QR Code
                    </Button>
                  </Link>
                  <Link href={`/admin/quiz/${quiz.id}/run/${run.id}`}>
                    <Button size="sm" className="cursor-pointer">
                      Host Controls
                    </Button>
                  </Link>
                  <Link
                    href={`/quiz/${quiz.id}/leaderboard/${run.id}`}
                    target="_blank"
                  >
                    <Button size="sm" variant="ghost" className="cursor-pointer">
                      Projector Board
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <QuizSettingsForm
        quizId={quiz.id}
        revision={quiz.revision}
        initialTitle={quiz.title}
        initialSettings={quiz.settings}
        onUpdated={(nextRev: number, title: string, settings: QuizSettings) =>
          setQuiz((prev) => ({
            ...prev,
            revision: nextRev,
            title,
            settings,
          }))
        }
      />

      <QuestionManager
        key={`${quiz.id}-${questions.length}-${quiz.revision}`}
        quizId={quiz.id}
        revision={quiz.revision}
        defaultDurationSec={quiz.settings.defaultDurationSec}
        defaultPoints={quiz.settings.defaultPoints}
        initialQuestions={questions}
        onSaved={() => {
          void refreshDetail();
        }}
      />

      <QuestionImportDialog
        quizId={quiz.id}
        open={importOpen}
        onOpenChange={setImportOpen}
        onCommitted={() => {
          void refreshDetail();
        }}
      />
    </div>
  );
}
