"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { ensureAnonymousStudentAuth } from "@/lib/firebase";
import { TEAM_NUMBERS, type PacingMode, type ScoringMode } from "@/lib/quiz/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { ShinyText } from "@/components/reactbits/shiny-text";
import { Magnet } from "@/components/reactbits/magnet";
import { QuizRulesDialog } from "@/components/quiz/quiz-rules-dialog";

interface StudentJoinFormProps {
  token: string;
  quizTitle: string;
  teamNames: Record<string, string>;
  defaultDurationSec: number;
  defaultPoints: number;
  rankingMode: "average" | "sum";
  pacingMode?: PacingMode;
  scoringMode?: ScoringMode;
}

export function StudentJoinForm({
  token,
  quizTitle,
  teamNames,
  defaultDurationSec,
  defaultPoints,
  rankingMode,
  pacingMode = "self_paced",
  scoringMode = "time_weighted",
}: StudentJoinFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [teamNumber, setTeamNumber] = useState<number>(1);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setError("Please enter your name");
      return;
    }
    setError("");
    setRulesOpen(true);
  }

  async function completeJoin() {
    setRulesOpen(false);
    setJoining(true);
    setError("");

    try {
      const user = await ensureAnonymousStudentAuth();
      const idToken = await user.getIdToken();

      const res = await fetch("/api/quiz/join", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          token,
          displayName: displayName.trim(),
          teamNumber,
          acknowledgedRules: true,
        }),
      });

      const data = (await res.json()) as {
        quizId?: string;
        runId?: string;
        error?: { message?: string };
      };

      if (!res.ok || !data.quizId || !data.runId) {
        throw new Error(data.error?.message || "Failed to join quiz lobby");
      }

      toast.success("Joined lobby!");
      router.replace(`/play/${data.quizId}/${data.runId}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not join quiz lobby";
      setError(msg);
      toast.error(msg);
      setJoining(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <BlurFade delay={0.1}>
          <div className="text-center space-y-2">
            <motion.div
              className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto"
              initial={{ scale: 0.85, rotate: -6 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200, damping: 16 }}
            >
              <img
                src="/logo.jpeg"
                alt="DIT Logo"
                className="w-16 h-16 object-contain rounded-xl"
              />
            </motion.div>
            <ShinyText
              text="DIT LIVE QUIZ"
              speed={4}
              className="text-xs font-bold tracking-wider uppercase text-primary"
            />
            <h1 className="text-2xl font-bold tracking-tight">{quizTitle}</h1>
            <p className="text-sm text-muted-foreground">
              Enter your name and choose your team (1–10) to join the lobby.
            </p>
          </div>
        </BlurFade>

        <BlurFade delay={0.2}>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="displayName">Your Name</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Alex Morgan"
                maxLength={80}
                required
                autoFocus
                className="h-12 text-base"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="teamNumber">Team (1–10)</Label>
              <select
                id="teamNumber"
                value={teamNumber}
                onChange={(e) => setTeamNumber(Number(e.target.value))}
                className="flex h-12 w-full rounded-md border border-input bg-background px-3 py-1 text-base"
              >
                {TEAM_NUMBERS.map((num) => (
                  <option key={num} value={num}>
                    {teamNames[String(num)] || `Team ${num}`}
                    {teamNames[String(num)] &&
                    teamNames[String(num)] !== `Team ${num}`
                      ? ` (Team ${num})`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p className="text-sm text-destructive font-medium" role="alert">
                {error}
              </p>
            )}

            <Magnet strength={0.1}>
              <Button
                type="submit"
                disabled={joining}
                className="w-full h-12 text-base cursor-pointer shadow-sm shadow-primary/20"
              >
                {joining ? "Joining Lobby..." : "Continue to Quiz"}
              </Button>
            </Magnet>
          </form>
        </BlurFade>
      </div>

      <QuizRulesDialog
        open={rulesOpen}
        onAcknowledge={() => {
          void completeJoin();
        }}
        defaultDurationSec={defaultDurationSec}
        defaultPoints={defaultPoints}
        rankingMode={rankingMode}
        pacingMode={pacingMode}
        scoringMode={scoringMode}
      />
    </div>
  );
}
