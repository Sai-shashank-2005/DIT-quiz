import { requireAdminSession } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { getRunRoster } from "@/lib/quiz/server/lobby";

export async function GET(
  _request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const session = await requireAdminSession();
    const { quizId, runId } = await context.params;
    const roster = await getRunRoster(quizId, runId, session.uid);
    return jsonOk({ ok: true, ...roster });
  } catch (err) {
    return handleApiError(err);
  }
}
