import { requireAdminSession } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { getRunRoster } from "@/lib/quiz/server/lobby";
import { getHostRunDetails } from "@/lib/quiz/server/runs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const session = await requireAdminSession();
    const { quizId, runId } = await context.params;
    const [hostState, roster] = await Promise.all([
      getHostRunDetails(quizId, runId, session.uid),
      getRunRoster(quizId, runId, session.uid),
    ]);
    return jsonOk({ ok: true, ...hostState, ...roster });
  } catch (err) {
    return handleApiError(err);
  }
}
