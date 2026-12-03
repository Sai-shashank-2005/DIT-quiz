import { adminSessionRequestSchema } from "@/lib/quiz/schemas";
import {
  clearAdminSessionCookie,
  createAdminSessionCookie,
  getAdminSession,
  requireOriginCheck,
  setAdminSessionCookie,
} from "@/lib/quiz/server/auth";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";
import { adminAuth } from "@/lib/firebase-admin";

export async function POST(request: Request) {
  try {
    requireOriginCheck(request);
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `admin-session:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });

    const { idToken } = await parseJsonBody(request, adminSessionRequestSchema);
    const sessionCookie = await createAdminSessionCookie(idToken);
    await setAdminSessionCookie(sessionCookie);

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    requireOriginCheck(request);
    const session = await getAdminSession();
    if (session) {
      try {
        await adminAuth.revokeRefreshTokens(session.uid);
      } catch {
        // Best-effort token revocation; always clear local cookie
      }
    }
    await clearAdminSessionCookie();
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
