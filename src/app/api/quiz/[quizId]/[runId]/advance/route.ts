import { advanceQuestionRequestSchema } from "@/lib/quiz/schemas";
import { requireStudentAuth } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";
import { advanceExpiredSelfPacedQuestion } from "@/lib/quiz/server/self-paced";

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
        key: `advance:uid:${student.uid}:${runId}`,
        limit: 60,
        windowMs: 60_000,
      }),
      enforceRateLimit({
        key: `advance:ip:${ip}`,
        limit: 5000,
        windowMs: 60_000,
      }),
    ]);

    const body = await parseJsonBody(request, advanceQuestionRequestSchema);
    const result = await advanceExpiredSelfPacedQuestion(
      quizId,
      runId,
      student.uid,
      body.roundId,
    );

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
