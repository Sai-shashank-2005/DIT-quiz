import { after } from "next/server";
import { submitAnswerRequestSchema } from "@/lib/quiz/schemas";
import { requireStudentAuth } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import {
  MIN_LIVE_REFRESH_FALLBACK_MS,
  refreshLiveLeaderboardIfVisible,
} from "@/lib/quiz/server/leaderboard";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";
import { submitQuizAnswer } from "@/lib/quiz/server/submit-answer";

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const student = await requireStudentAuth(request);
    const ip = getClientIp(request);
    const { quizId, runId } = await context.params;

    await Promise.all([
      enforceRateLimit({
        key: `answer:uid:${student.uid}:${runId}`,
        limit: 60,
        windowMs: 60_000,
      }),
      enforceRateLimit({
        key: `answer:ip:${ip}`,
        limit: 5000,
        windowMs: 60_000,
      }),
    ]);

    const body = await parseJsonBody(request, submitAnswerRequestSchema);
    const receipt = await submitQuizAnswer(
      {
        quizId,
        runId,
        uid: student.uid,
        roundId: body.roundId,
        selectedOptionId: body.selectedOptionId,
        requestId: body.requestId,
      },
      { skipLeaderboardRefresh: true },
    );

    after(() =>
      refreshLiveLeaderboardIfVisible(quizId, runId, {
        minIntervalMs: MIN_LIVE_REFRESH_FALLBACK_MS,
      }),
    );

    return jsonOk(receipt);
  } catch (err) {
    return handleApiError(err);
  }
}
