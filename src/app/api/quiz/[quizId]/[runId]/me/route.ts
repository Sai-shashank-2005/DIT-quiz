import { requireStudentAuth } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { getStudentMe } from "@/lib/quiz/server/lobby";

export async function GET(
  request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const student = await requireStudentAuth(request);
    const { quizId, runId } = await context.params;
    const data = await getStudentMe(quizId, runId, student.uid);
    return jsonOk({ ok: true, ...data });
  } catch (err) {
    return handleApiError(err);
  }
}
