"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useCountdown } from "@/hooks/use-server-clock";
import type { SanitizedQuestion } from "@/hooks/use-quiz-control";
import type { OptionId, PacingMode, ScoringMode } from "@/lib/quiz/schemas";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ReceiptState {
  roundId: string;
  receiptId: string;
  selectedOptionId: OptionId;
  receivedAt: string;
}

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_AUTO_ADVANCE_RETRIES = 4;

async function postJsonWithTimeout<T>(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: T | null = null;
    if (text) {
      try {
        data = JSON.parse(text) as T;
      } catch {
        data = null;
      }
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timeout);
  }
}

interface QuestionViewProps {
  quizId: string;
  runId: string;
  question: SanitizedQuestion;
  totalQuestions: number;
  existingReceipt: ReceiptState | null;
  onReceipt: (receipt: ReceiptState) => void;
  pacingMode?: PacingMode;
  scoringMode?: ScoringMode;
  onSelfPacedAdvance?: (
    nextQuestion: SanitizedQuestion | null,
    completed: boolean,
  ) => void;
  onSyncSession?: () => Promise<void>;
}

export function QuestionView({
  quizId,
  runId,
  question,
  totalQuestions,
  existingReceipt,
  onReceipt,
  pacingMode = "host_paced",
  scoringMode = "time_weighted",
  onSelfPacedAdvance,
  onSyncSession,
}: QuestionViewProps) {
  const { getIdToken } = useAuth(runId);
  const { remainingSec, expired } = useCountdown(question.closesAtMs);
  const [selected, setSelected] = useState<OptionId | null>(
    existingReceipt?.selectedOptionId ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [advanceRetryTick, setAdvanceRetryTick] = useState(0);
  const [error, setError] = useState("");
  const requestIdRef = useRef<{ key: string; id: string } | null>(null);
  const advancingRoundRef = useRef<string | null>(null);
  const advanceRetriesRef = useRef<number>(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSelected(existingReceipt?.selectedOptionId ?? null);
    setError("");
    setAdvancing(false);
    requestIdRef.current = null;
    advancingRoundRef.current = null;
    advanceRetriesRef.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [question.roundId, existingReceipt?.selectedOptionId]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  const isSelfPaced = pacingMode === "self_paced";
  const submitted = Boolean(existingReceipt);
  const locked = submitted || expired || submitting || advancing;

  const timerAnnouncement =
    remainingSec === 10
      ? "10 seconds remaining"
      : remainingSec === 5
        ? "5 seconds remaining"
        : remainingSec === 0
          ? "Time is up"
          : "";

  const advanceOnExpiry = useCallback(
    async (roundId: string, manual = false) => {
      if (advancingRoundRef.current === roundId) return;
      advancingRoundRef.current = roundId;
      setAdvancing(true);
      if (manual) {
        advanceRetriesRef.current = 0;
        setError("");
      }

      try {
        const idToken = await getIdToken();
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (idToken) {
          headers.Authorization = `Bearer ${idToken}`;
        }
        const res = await postJsonWithTimeout<{
          question?: SanitizedQuestion | null;
          completed?: boolean;
          error?: { code?: string; message?: string };
        }>(`/api/quiz/${quizId}/${runId}/advance`, headers, { roundId });

        const data = res.data;

        if (!res.ok || !data) {
          if (
            (res.status === 409 || res.status >= 500) &&
            advanceRetriesRef.current < MAX_AUTO_ADVANCE_RETRIES
          ) {
            advanceRetriesRef.current += 1;
            const delayMs = res.status === 409 ? 800 : 1500;
            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null;
              if (advancingRoundRef.current === roundId) {
                advancingRoundRef.current = null;
                setAdvancing(false);
                setAdvanceRetryTick((t) => t + 1);
              }
            }, delayMs);
            return;
          }
          throw new Error(
            data?.error?.message ||
              (res.status >= 500
                ? "Server timed out while loading next question. Tap Retry."
                : "Could not advance question"),
          );
        }

        toast.info(
          data.completed
            ? "Time's up! All questions finished."
            : "Time's up! Moving to next question...",
        );
        onSelfPacedAdvance?.(data.question ?? null, Boolean(data.completed));
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === "AbortError";
        if (advanceRetriesRef.current < MAX_AUTO_ADVANCE_RETRIES) {
          advanceRetriesRef.current += 1;
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            if (advancingRoundRef.current === roundId) {
              advancingRoundRef.current = null;
              setAdvancing(false);
              setAdvanceRetryTick((t) => t + 1);
            }
          }, 1500);
          return;
        }
        const msg = isAbort
          ? "Request timed out while loading next question. Tap Retry."
          : err instanceof Error
            ? err.message
            : "Could not load next question";
        setError(msg);
        advancingRoundRef.current = null;
      } finally {
        if (!retryTimerRef.current) {
          setAdvancing(false);
        }
      }
    },
    [getIdToken, onSelfPacedAdvance, quizId, runId],
  );

  useEffect(() => {
    if (
      isSelfPaced &&
      expired &&
      !submitted &&
      !submitting &&
      advancingRoundRef.current !== question.roundId &&
      advanceRetriesRef.current <= MAX_AUTO_ADVANCE_RETRIES
    ) {
      void advanceOnExpiry(question.roundId);
    }
  }, [
    advanceOnExpiry,
    advanceRetryTick,
    expired,
    isSelfPaced,
    question.roundId,
    submitted,
    submitting,
  ]);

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
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }

      const res = await postJsonWithTimeout<{
        accepted?: boolean;
        receiptId?: string;
        receivedAt?: string;
        selectedOptionId?: OptionId;
        nextQuestion?: SanitizedQuestion | null;
        completed?: boolean;
        error?: { code?: string; message?: string };
      }>(`/api/quiz/${quizId}/${runId}/answers`, headers, {
        roundId: question.roundId,
        selectedOptionId: selected,
        requestId,
      });

      const data = res.data;

      if (!res.ok || !data?.accepted) {
        if (isSelfPaced && data?.error?.code === "DEADLINE_PASSED") {
          void advanceOnExpiry(question.roundId, true);
          return;
        }
        if (isSelfPaced && data?.error?.code === "CONFLICT" && onSyncSession) {
          await onSyncSession();
          return;
        }
        throw new Error(
          data?.error?.message ||
            (res.status >= 500
              ? "Server took too long to respond. Please tap Submit again."
              : "Answer submission rejected"),
        );
      }

      if (isSelfPaced) {
        toast.success(
          data.completed
            ? "Final answer submitted!"
            : "Submitted! Moving to next question...",
        );
        onSelfPacedAdvance?.(
          data.nextQuestion ?? null,
          Boolean(data.completed),
        );
        return;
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
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      const msg = isAbort
        ? "Request timed out. Please tap Submit again."
        : err instanceof Error
          ? err.message
          : "Could not submit answer";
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
          <div className="p-3.5 rounded-xl border border-destructive/30 bg-destructive/5 text-destructive text-sm font-medium text-center space-y-2.5">
            <p>
              {isSelfPaced
                ? advancing
                  ? "Time up — loading next question..."
                  : "Time up — ready to move to the next question."
                : "Time up — waiting for host to close or advance."}
            </p>
            {isSelfPaced && !advancing && (
              <div className="flex flex-wrap gap-2 justify-center">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void advanceOnExpiry(question.roundId, true)}
                  className="cursor-pointer"
                >
                  Load Next Question
                </Button>
                {onSyncSession && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void onSyncSession()}
                    className="cursor-pointer"
                  >
                    Sync Session
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <Button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!selected || locked}
              className="w-full h-12 text-base cursor-pointer"
            >
              {submitting
                ? "Submitting..."
                : selected
                  ? isSelfPaced
                    ? `Submit Option ${selected} & Next`
                    : `Lock In Option ${selected}`
                  : "Select an Option"}
            </Button>
            {scoringMode === "time_weighted" && (
              <p className="text-[11px] text-center text-muted-foreground">
                90% for correct answer + up to 10% speed bonus for faster
                completion
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
