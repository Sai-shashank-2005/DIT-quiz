import { joinQuizRequestSchema } from "@/lib/quiz/schemas";
import { requireStudentAuth } from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { joinQuizWithToken } from "@/lib/quiz/server/lobby";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";

export async function POST(request: Request) {
  try {
    const student = await requireStudentAuth(request);
    const ip = getClientIp(request);
    await Promise.all([
      enforceRateLimit({
        key: `join:uid:${student.uid}`,
        limit: 20,
        windowMs: 60_000,
      }),
      enforceRateLimit({
        key: `join:ip:${ip}`,
        limit: 2000,
        windowMs: 60_000,
      }),
    ]);

    const body = await parseJsonBody(request, joinQuizRequestSchema);
    const result = await joinQuizWithToken(student.uid, body);
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
