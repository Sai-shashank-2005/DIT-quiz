import { patchRosterStudentSchema } from "@/lib/quiz/schemas";
import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { patchRosterStudent } from "@/lib/quiz/server/lobby";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ quizId: string; runId: string; uid: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId, runId, uid } = await context.params;
    const body = await parseJsonBody(request, patchRosterStudentSchema);
    const result = await patchRosterStudent(
      quizId,
      runId,
      uid,
      session.uid,
      body,
    );
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
