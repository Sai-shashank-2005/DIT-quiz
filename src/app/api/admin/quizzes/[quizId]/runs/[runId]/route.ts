import { requireAdminSession } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { getHostRunSnapshot } from "@/lib/quiz/server/runs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const session = await requireAdminSession();
    const { quizId, runId } = await context.params;
    const snapshot = await getHostRunSnapshot(quizId, runId, session.uid);
    return jsonOk({ ok: true, ...snapshot });
  } catch (err) {
    return handleApiError(err);
  }
}
