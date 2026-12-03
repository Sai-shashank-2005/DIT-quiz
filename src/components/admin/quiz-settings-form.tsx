"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  TEAM_NUMBERS,
  type PacingMode,
  type QuizSettings,
  type RankingMode,
  type ScoringMode,
  type ShowCorrectness,
} from "@/lib/quiz/schemas";

interface QuizSettingsFormProps {
  quizId: string;
  revision: number;
  initialTitle: string;
  initialSettings: QuizSettings;
  onUpdated: (nextRevision: number, title: string, settings: QuizSettings) => void;
}

export function QuizSettingsForm({
  quizId,
  revision,
  initialTitle,
  initialSettings,
  onUpdated,
}: QuizSettingsFormProps) {
  const [title, setTitle] = useState(initialTitle);
  const [defaultDurationSec, setDefaultDurationSec] = useState(
    initialSettings.defaultDurationSec,
  );
  const [defaultPoints, setDefaultPoints] = useState(
    initialSettings.defaultPoints,
  );
  const [rankingMode, setRankingMode] = useState<RankingMode>(
    initialSettings.rankingMode,
  );
  const [showCorrectness, setShowCorrectness] = useState<ShowCorrectness>(
    initialSettings.showCorrectness,
  );
  const [pacingMode, setPacingMode] = useState<PacingMode>(
    initialSettings.pacingMode ?? "self_paced",
  );
  const [scoringMode, setScoringMode] = useState<ScoringMode>(
    initialSettings.scoringMode ?? "time_weighted",
  );
  const [teamNames, setTeamNames] = useState<Record<string, string>>(
    initialSettings.teamNames || {},
  );
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedTeamNames: Record<string, string> = {};
      for (const num of TEAM_NUMBERS) {
        const key = String(num);
        const val = (teamNames[key] || "").trim();
        if (val) cleanedTeamNames[key] = val;
      }

      const settings: QuizSettings = {
        defaultDurationSec: Number(defaultDurationSec),
        defaultPoints: Number(defaultPoints),
        rankingMode,
        showCorrectness,
        pacingMode,
        scoringMode,
        teamNames: cleanedTeamNames,
        allowLateJoin: false,
      };

      const res = await fetch(`/api/admin/quizzes/${quizId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          settings,
          expectedRevision: revision,
        }),
      });
      const data = (await res.json()) as {
        revision?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to update settings");
        return;
      }
      toast.success("Quiz settings updated");
      onUpdated(data.revision ?? revision + 1, title.trim(), settings);
    } catch {
      toast.error("Failed to update settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Quiz Settings</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="quizTitle">Quiz Title</Label>
            <Input
              id="quizTitle"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={120}
            />
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="defaultDurationSec">
                Default Timer (5–300s)
              </Label>
              <Input
                id="defaultDurationSec"
                type="number"
                min={5}
                max={300}
                value={defaultDurationSec}
                onChange={(e) => setDefaultDurationSec(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="defaultPoints">Default Points</Label>
              <Input
                id="defaultPoints"
                type="number"
                min={1}
                max={10000}
                value={defaultPoints}
                onChange={(e) => setDefaultPoints(Number(e.target.value))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rankingMode">Team Ranking Mode</Label>
              <select
                id="rankingMode"
                value={rankingMode}
                onChange={(e) => setRankingMode(e.target.value as RankingMode)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="average">Average (fair across team sizes)</option>
                <option value="sum">Sum (total team points)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="showCorrectness">Correctness Reveal</Label>
              <select
                id="showCorrectness"
                value={showCorrectness}
                onChange={(e) =>
                  setShowCorrectness(e.target.value as ShowCorrectness)
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="after_end">After quiz ends (default)</option>
                <option value="after_close">After each question closes</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pacingMode">Question Pacing & Shuffle</Label>
              <select
                id="pacingMode"
                value={pacingMode}
                onChange={(e) => setPacingMode(e.target.value as PacingMode)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="self_paced">
                  Auto-Advance & Shuffled per Student (Recommended)
                </option>
                <option value="host_paced">
                  Host-Controlled (Same Question for All)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="scoringMode">Scoring Formula</Label>
              <select
                id="scoringMode"
                value={scoringMode}
                onChange={(e) => setScoringMode(e.target.value as ScoringMode)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="time_weighted">
                  90% Accuracy + 10% Completion Speed (Recommended)
                </option>
                <option value="fixed">100% Fixed Points</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">
              Optional Team Display Names (Teams 1–10)
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {TEAM_NUMBERS.map((num) => (
                <Input
                  key={num}
                  value={teamNames[String(num)] || ""}
                  onChange={(e) =>
                    setTeamNames((prev) => ({
                      ...prev,
                      [String(num)]: e.target.value,
                    }))
                  }
                  placeholder={`Team ${num}`}
                  maxLength={60}
                  className="text-xs h-8"
                />
              ))}
            </div>
          </div>

          <Button type="submit" disabled={saving} className="cursor-pointer">
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
