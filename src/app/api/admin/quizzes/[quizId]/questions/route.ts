import { updateQuestionsRequestSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { saveDraftQuestions } from "@/lib/quiz/server/quizzes";

export async function PUT(
  request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    const body = await parseJsonBody(request, updateQuestionsRequestSchema);
    const result = await saveDraftQuestions(quizId, session.uid, body);
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
