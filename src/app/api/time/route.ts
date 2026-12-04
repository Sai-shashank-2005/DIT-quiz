import { handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `time:${ip}`,
      limit: 5000,
      windowMs: 60_000,
    });
    return jsonOk({ serverNowMs: Date.now() });
  } catch (err) {
    return handleApiError(err);
  }
}
