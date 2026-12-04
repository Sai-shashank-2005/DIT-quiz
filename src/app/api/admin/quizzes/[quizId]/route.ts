import { updateQuizRequestSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import {
  deleteQuiz,
  getAdminQuizDetail,
  updateQuiz,
} from "@/lib/quiz/server/quizzes";

export async function GET(
  _request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    const detail = await getAdminQuizDetail(quizId, session.uid);
    return jsonOk({ ok: true, ...detail });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    const body = await parseJsonBody(request, updateQuizRequestSchema);
    const result = await updateQuiz(quizId, session.uid, body);
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    const force = new URL(request.url).searchParams.get("force") === "true";
    const result = await deleteQuiz(quizId, session.uid, { force });
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
