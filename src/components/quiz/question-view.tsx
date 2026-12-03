"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useCountdown } from "@/hooks/use-server-clock";
import type { SanitizedQuestion } from "@/hooks/use-quiz-control";
import type { OptionId } from "@/lib/quiz/schemas";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ReceiptState {
  roundId: string;
  receiptId: string;
  selectedOptionId: OptionId;
  receivedAt: string;
}

interface QuestionViewProps {
  quizId: string;
  runId: string;
  question: SanitizedQuestion;
  totalQuestions: number;
  existingReceipt: ReceiptState | null;
  onReceipt: (receipt: ReceiptState) => void;
}

export function QuestionView({
  quizId,
  runId,
  question,
  totalQuestions,
  existingReceipt,
  onReceipt,
}: QuestionViewProps) {
  const { getIdToken } = useAuth();
  const { remainingSec, expired } = useCountdown(question.closesAtMs);
  const [selected, setSelected] = useState<OptionId | null>(
    existingReceipt?.selectedOptionId ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const requestIdRef = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    setSelected(existingReceipt?.selectedOptionId ?? null);
    setError("");
    requestIdRef.current = null;
  }, [question.roundId, existingReceipt?.selectedOptionId]);

  const submitted = Boolean(existingReceipt);
  const locked = submitted || expired || submitting;

  const timerAnnouncement =
    remainingSec === 10
      ? "10 seconds remaining"
      : remainingSec === 5
        ? "5 seconds remaining"
        : remainingSec === 0
          ? "Time is up"
          : "";

  function getStableRequestId(opt: OptionId): string {
    const key = `${question.roundId}:${opt}`;
    if (requestIdRef.current?.key === key) {
      return requestIdRef.current.id;
    }
    const id = crypto.randomUUID();
    requestIdRef.current = { key, id };
    return id;
  }

  async function handleSubmit() {
    if (!selected || locked) return;
    setSubmitting(true);
    setError("");

    try {
      const idToken = await getIdToken();
      const requestId = getStableRequestId(selected);

      const res = await fetch(`/api/quiz/${quizId}/${runId}/answers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          roundId: question.roundId,
          selectedOptionId: selected,
          requestId,
        }),
      });

      const data = (await res.json()) as {
        accepted?: boolean;
        receiptId?: string;
        receivedAt?: string;
        selectedOptionId?: OptionId;
        error?: { message?: string };
      };

      if (!res.ok || !data.accepted) {
        throw new Error(data.error?.message || "Answer submission rejected");
      }

      const nextReceipt: ReceiptState = {
        roundId: question.roundId,
        receiptId: data.receiptId || requestId,
        selectedOptionId: data.selectedOptionId || selected,
        receivedAt: data.receivedAt || new Date().toISOString(),
      };
      onReceipt(nextReceipt);
      toast.success("Answer submitted!");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not submit answer";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="outline">
            Question {question.index + 1} of {totalQuestions}
          </Badge>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-mono">
              {question.points} pts
            </Badge>
            <Badge
              variant={
                expired || remainingSec <= 5 ? "destructive" : "default"
              }
              className="font-mono tabular-nums text-sm px-2.5 py-0.5"
            >
              {expired ? "Time up" : `${remainingSec}s`}
            </Badge>
          </div>
        </div>

        <span className="sr-only" aria-live="polite">
          {timerAnnouncement}
        </span>

        <CardTitle className="text-lg sm:text-xl leading-snug">
          {question.prompt}
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="radiogroup"
          aria-label="Answer options"
          className="space-y-2.5"
        >
          {question.options.map((opt) => {
            const isSelected = selected === opt.id;
            return (
              <motion.button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={locked}
                whileTap={locked ? undefined : { scale: 0.99 }}
                onClick={() => !locked && setSelected(opt.id)}
                className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start gap-3 min-h-[56px] ${
                  isSelected
                    ? "border-primary bg-primary/10 shadow-xs"
                    : "border-border bg-card hover:border-primary/40"
                } ${locked ? "opacity-80 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <span
                  className={`w-7 h-7 rounded-lg font-mono text-sm font-bold flex items-center justify-center shrink-0 ${
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {opt.id}
                </span>
                <span className="text-sm sm:text-base font-medium pt-0.5">
                  {opt.text}
                </span>
              </motion.button>
            );
          })}
        </div>

        {error && (
          <p className="text-sm text-destructive font-medium" role="alert">
            {error}
          </p>
        )}

        {submitted && existingReceipt ? (
          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-sm space-y-1">
            <p className="font-semibold">
              Answer Submitted: Option {existingReceipt.selectedOptionId}
            </p>
            <p className="text-xs opacity-80 font-mono">
              Receipt {existingReceipt.receiptId.slice(0, 8)} · Locked until
              next question
            </p>
          </div>
        ) : expired ? (
          <div className="p-3.5 rounded-xl border border-destructive/30 bg-destructive/5 text-destructive text-sm font-medium text-center">
            Time up — waiting for host to close or advance.
          </div>
        ) : (
          <Button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!selected || locked}
            className="w-full h-12 text-base cursor-pointer"
          >
            {submitting
              ? "Submitting..."
              : selected
                ? `Lock In Option ${selected}`
                : "Select an Option"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
