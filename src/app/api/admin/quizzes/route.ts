import { createQuizRequestSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { createQuiz, listAdminQuizzes } from "@/lib/quiz/server/quizzes";

export async function GET() {
  try {
    const session = await requireAdminSession();
    const quizzes = await listAdminQuizzes(session.uid);
    return jsonOk({ ok: true, quizzes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const body = await parseJsonBody(request, createQuizRequestSchema);
    const result = await createQuiz(session.uid, body);
    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
