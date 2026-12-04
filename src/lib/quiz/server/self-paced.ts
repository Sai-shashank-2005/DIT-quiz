import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApiErrorCode, OptionId } from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";

export interface SanitizedSelfPacedQuestion {
  roundId: string;
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  index: number;
  points: number;
  opensAtMs: number;
  closesAtMs: number;
  revision: number;
}

export interface SelfPacedStatePayload {
  completed: boolean;
  question: SanitizedSelfPacedQuestion | null;
  currentStepIndex: number;
}

export function buildSelfPacedRoundId(questionId: string): string {
  return `sp_${questionId}`;
}

export async function getOrAdvanceSelfPacedQuestion(
  quizId: string,
  runId: string,
  uid: string,
): Promise<SelfPacedStatePayload> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("rpc_get_or_advance_self_paced", {
    p_quiz_id: quizId,
    p_run_id: runId,
    p_uid: uid,
  });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load quiz progress");
  }

  const res = data as {
    ok: boolean;
    code?: ApiErrorCode;
    message?: string;
    completed?: boolean;
    question?: SanitizedSelfPacedQuestion | null;
    currentStepIndex?: number;
  };

  if (!res.ok) {
    throw new AppError(
      res.code ?? "SERVICE_UNAVAILABLE",
      res.message ?? "Could not load quiz progress",
    );
  }

  return {
    completed: Boolean(res.completed),
    question: res.question ?? null,
    currentStepIndex: res.currentStepIndex ?? 0,
  };
}

export async function advanceExpiredSelfPacedQuestion(
  quizId: string,
  runId: string,
  uid: string,
  roundId: string,
): Promise<SelfPacedStatePayload> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc(
    "rpc_advance_expired_self_paced",
    {
      p_quiz_id: quizId,
      p_run_id: runId,
      p_uid: uid,
      p_round_id: roundId,
    },
  );

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not advance question");
  }

  const res = data as {
    ok: boolean;
    code?: ApiErrorCode;
    message?: string;
    completed?: boolean;
    question?: SanitizedSelfPacedQuestion | null;
    currentStepIndex?: number;
  };

  if (!res.ok) {
    throw new AppError(
      res.code ?? "CONFLICT",
      res.message ?? "Could not advance question",
    );
  }

  return {
    completed: Boolean(res.completed),
    question: res.question ?? null,
    currentStepIndex: res.currentStepIndex ?? 0,
  };
}
