import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { rotateRunJoinToken } from "@/lib/quiz/server/lobby";
import { getOriginFromHeaders } from "@/lib/quiz/server/tokens";

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId, runId } = await context.params;
    const originFallback =
      getOriginFromHeaders(request.headers) ?? new URL(request.url).origin;
    const result = await rotateRunJoinToken(
      quizId,
      runId,
      session.uid,
      originFallback,
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
