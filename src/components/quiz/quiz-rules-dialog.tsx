"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { PacingMode, ScoringMode } from "@/lib/quiz/schemas";

interface QuizRulesDialogProps {
  open: boolean;
  onAcknowledge: () => void;
  defaultDurationSec: number;
  defaultPoints: number;
  rankingMode: "average" | "sum";
  pacingMode?: PacingMode;
  scoringMode?: ScoringMode;
}

export function QuizRulesDialog({
  open,
  onAcknowledge,
  defaultDurationSec,
  defaultPoints,
  rankingMode,
  pacingMode = "self_paced",
  scoringMode = "time_weighted",
}: QuizRulesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Quiz Rules & Scoring</DialogTitle>
          <DialogDescription>
            Review how this live quiz works before entering the lobby.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2.5 text-sm text-muted-foreground list-disc pl-5">
          {pacingMode === "self_paced" ? (
            <li>
              Questions are{" "}
              <strong className="text-foreground">
                shuffled per participant
              </strong>{" "}
              and move automatically to the next question as soon as you submit
              or when time runs out.
            </li>
          ) : (
            <li>
              All students see the{" "}
              <strong className="text-foreground">
                same question at the same time
              </strong>{" "}
              controlled by the host.
            </li>
          )}
          <li>
            Each question has a{" "}
            <strong className="text-foreground">
              maximum time limit of {defaultDurationSec}s
            </strong>{" "}
            (server-enforced). Submit before time runs out.
          </li>
          <li>
            You get{" "}
            <strong className="text-foreground">one final submission</strong>{" "}
            per question — answers cannot be changed once submitted.
          </li>
          <li>
            {scoringMode === "time_weighted" ? (
              <>
                Correct answers earn{" "}
                <strong className="text-foreground">
                  90% for accuracy + up to 10% speed bonus
                </strong>{" "}
                based on completion time (default {defaultPoints} max pts); wrong
                or unanswered questions score 0.
              </>
            ) : (
              <>
                Correct answers earn question points (default {defaultPoints});
                wrong or unanswered questions score 0.
              </>
            )}
          </li>
          <li>
            Team rankings use{" "}
            <strong className="text-foreground">
              {rankingMode === "average"
                ? "team average across the frozen roster"
                : "total team points"}
            </strong>
            .
          </li>
        </ul>

        <DialogFooter>
          <Button
            type="button"
            onClick={onAcknowledge}
            className="w-full h-11 cursor-pointer"
          >
            I Understand — Join Lobby
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
