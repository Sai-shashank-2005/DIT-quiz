import { publishQuizRequestSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { publishQuizVersion } from "@/lib/quiz/server/quizzes";

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    const body = await parseJsonBody(request, publishQuizRequestSchema);
    const result = await publishQuizVersion(
      quizId,
      session.uid,
      body.expectedRevision,
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
