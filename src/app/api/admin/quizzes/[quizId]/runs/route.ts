import { createRunRequestSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { createQuizRun } from "@/lib/quiz/server/lobby";
import { getOriginFromHeaders } from "@/lib/quiz/server/tokens";

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    const body = await parseJsonBody(request, createRunRequestSchema);
    const originFallback =
      getOriginFromHeaders(request.headers) ?? new URL(request.url).origin;
    const result = await createQuizRun(
      quizId,
      session.uid,
      body.versionId,
      originFallback,
    );
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
