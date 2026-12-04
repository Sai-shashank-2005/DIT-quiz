import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ApiErrorCode, OptionId } from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";
import { refreshLiveLeaderboardIfVisible } from "@/lib/quiz/server/leaderboard";
import type { SanitizedSelfPacedQuestion } from "@/lib/quiz/server/self-paced";

export interface SubmitAnswerInput {
  quizId: string;
  runId: string;
  uid: string;
  roundId: string;
  selectedOptionId: OptionId;
  requestId: string;
}

export interface SubmitAnswerReceipt {
  accepted: true;
  receiptId: string;
  receivedAt: string;
  selectedOptionId: OptionId;
  nextQuestion?: SanitizedSelfPacedQuestion | null;
  completed?: boolean;
}

export async function submitQuizAnswer(
  input: SubmitAnswerInput,
  options?: { skipLeaderboardRefresh?: boolean },
): Promise<SubmitAnswerReceipt> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("rpc_submit_quiz_answer", {
    p_quiz_id: input.quizId,
    p_run_id: input.runId,
    p_uid: input.uid,
    p_round_id: input.roundId,
    p_selected_option_id: input.selectedOptionId,
    p_request_id: input.requestId,
  });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not submit answer");
  }

  const res = data as {
    ok: boolean;
    code?: ApiErrorCode;
    message?: string;
    accepted?: true;
    receiptId?: string;
    receivedAt?: string;
    selectedOptionId?: OptionId;
    nextQuestion?: SanitizedSelfPacedQuestion | null;
    completed?: boolean;
  };

  if (!res.ok || !res.accepted) {
    throw new AppError(
      res.code ?? "CONFLICT",
      res.message ?? "Answer submission rejected",
    );
  }

  if (!options?.skipLeaderboardRefresh) {
    await refreshLiveLeaderboardIfVisible(input.quizId, input.runId, {
      minIntervalMs: 2500,
    });
  }

  return {
    accepted: true,
    receiptId: res.receiptId || input.requestId,
    receivedAt: res.receivedAt || new Date().toISOString(),
    selectedOptionId: res.selectedOptionId || input.selectedOptionId,
    ...(res.nextQuestion !== undefined ? { nextQuestion: res.nextQuestion } : {}),
    ...(res.completed !== undefined ? { completed: res.completed } : {}),
  };
}
