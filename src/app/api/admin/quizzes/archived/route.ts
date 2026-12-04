import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { deleteArchivedQuizzes } from "@/lib/quiz/server/quizzes";

export async function DELETE(request: Request) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const result = await deleteArchivedQuizzes(session.uid);
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
