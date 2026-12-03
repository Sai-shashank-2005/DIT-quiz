import { requireStudentAuth } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { getStudentOwnResults } from "@/lib/quiz/server/results";

export async function GET(
  request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const student = await requireStudentAuth(request);
    const { quizId, runId } = await context.params;
    const results = await getStudentOwnResults(quizId, runId, student.uid);
    return jsonOk({ ok: true, ...results });
  } catch (err) {
    return handleApiError(err);
  }
}
