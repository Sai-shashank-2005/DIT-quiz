import { adminSessionRequestSchema } from "@/lib/quiz/schemas";
import {
  clearAdminSessionCookie,
  createAdminSessionCookie,
  createAdminSessionCookieFromPassword,
  requireOriginCheck,
  setAdminSessionCookie,
} from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";

export async function POST(request: Request) {
  try {
    requireOriginCheck(request);
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `admin-session:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });

    const body = await parseJsonBody(request, adminSessionRequestSchema);
    const sessionCookie =
      "email" in body
        ? await createAdminSessionCookieFromPassword(body.email, body.password)
        : await createAdminSessionCookie(body.idToken);

    await setAdminSessionCookie(sessionCookie);

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    requireOriginCheck(request);
    await clearAdminSessionCookie();
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
