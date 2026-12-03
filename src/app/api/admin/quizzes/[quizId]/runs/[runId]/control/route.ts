import { controlRunRequestSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { controlQuizRun } from "@/lib/quiz/server/runs";

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId, runId } = await context.params;
    const body = await parseJsonBody(request, controlRunRequestSchema);
    const result = await controlQuizRun(quizId, runId, session.uid, body);
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
