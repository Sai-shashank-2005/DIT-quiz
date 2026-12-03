"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FadeIn } from "@/components/fade-in";
import type {
  PacingMode,
  RankingMode,
  ScoringMode,
  ShowCorrectness,
} from "@/lib/quiz/schemas";

export default function NewQuizPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [defaultDurationSec, setDefaultDurationSec] = useState(30);
  const [defaultPoints, setDefaultPoints] = useState(100);
  const [rankingMode, setRankingMode] = useState<RankingMode>("average");
  const [showCorrectness, setShowCorrectness] =
    useState<ShowCorrectness>("after_end");
  const [pacingMode, setPacingMode] = useState<PacingMode>("self_paced");
  const [scoringMode, setScoringMode] = useState<ScoringMode>("time_weighted");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/admin/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          settings: {
            defaultDurationSec: Number(defaultDurationSec),
            defaultPoints: Number(defaultPoints),
            rankingMode,
            showCorrectness,
            pacingMode,
            scoringMode,
            teamNames: {},
            allowLateJoin: false,
          },
        }),
      });
      const data = (await res.json()) as {
        quizId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.quizId) {
        toast.error(data.error?.message || "Failed to create quiz");
        setLoading(false);
        return;
      }
      toast.success("Quiz draft created");
      router.push(`/admin/quiz/${data.quizId}`);
    } catch {
      toast.error("Failed to create quiz");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title="New Quiz"
        backLabel="Dashboard"
        backHref="/admin/dashboard"
      />

      <div className="flex-1 p-5 max-w-lg mx-auto w-full">
        <FadeIn>
          <form onSubmit={handleSubmit} className="space-y-5 pt-2">
            <div className="space-y-2">
              <Label htmlFor="title">Quiz Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., DIT Tech Quiz Finals 2026"
                required
                maxLength={120}
                className="h-12 text-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="duration">Question Timer (5–300s)</Label>
                <Input
                  id="duration"
                  type="number"
                  min={5}
                  max={300}
                  value={defaultDurationSec}
                  onChange={(e) =>
                    setDefaultDurationSec(Number(e.target.value))
                  }
                  required
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="points">Points per Question</Label>
                <Input
                  id="points"
                  type="number"
                  min={1}
                  max={10000}
                  value={defaultPoints}
                  onChange={(e) => setDefaultPoints(Number(e.target.value))}
                  required
                  className="h-11"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="rankingMode">Team Ranking Mode (Teams 1–10)</Label>
              <select
                id="rankingMode"
                value={rankingMode}
                onChange={(e) => setRankingMode(e.target.value as RankingMode)}
                className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="average">
                  Average score across frozen team roster (Recommended)
                </option>
                <option value="sum">Sum of team member scores</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="showCorrectness">
                Answer Key & Correctness Visibility
              </Label>
              <select
                id="showCorrectness"
                value={showCorrectness}
                onChange={(e) =>
                  setShowCorrectness(e.target.value as ShowCorrectness)
                }
                className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="after_end">
                  Only after quiz ends (Recommended)
                </option>
                <option value="after_close">After each question closes</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pacingMode">Question Pacing & Shuffle</Label>
              <select
                id="pacingMode"
                value={pacingMode}
                onChange={(e) => setPacingMode(e.target.value as PacingMode)}
                className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="self_paced">
                  Auto-Advance & Shuffled per Student (Recommended)
                </option>
                <option value="host_paced">
                  Host-Controlled (Same Question for All)
                </option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="scoringMode">Scoring Formula</Label>
              <select
                id="scoringMode"
                value={scoringMode}
                onChange={(e) => setScoringMode(e.target.value as ScoringMode)}
                className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="time_weighted">
                  90% Accuracy + 10% Completion Speed (Recommended)
                </option>
                <option value="fixed">100% Fixed Points</option>
              </select>
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-base cursor-pointer"
              disabled={loading}
            >
              {loading ? "Creating..." : "Create Quiz Draft"}
            </Button>
          </form>
        </FadeIn>
      </div>
    </div>
  );
}
