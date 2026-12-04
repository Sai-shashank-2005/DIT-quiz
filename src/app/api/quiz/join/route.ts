import crypto from "node:crypto";
import { cookies } from "next/headers";
import { after } from "next/server";
import { joinQuizRequestSchema } from "@/lib/quiz/schemas";
import { handleApiError, jsonOk, parseJsonBody } from "@/lib/quiz/server/http";
import {
  MIN_LIVE_REFRESH_FALLBACK_MS,
  refreshLiveLeaderboardIfVisible,
} from "@/lib/quiz/server/leaderboard";
import { joinQuizWithToken } from "@/lib/quiz/server/lobby";
import { enforceRateLimit, getClientIp } from "@/lib/quiz/server/rate-limit";
import {
  STUDENT_SESSION_COOKIE,
  signStudentToken,
  verifyStudentToken,
} from "@/lib/quiz/server/student-token";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `join:ip:${ip}`,
      limit: 2000,
      windowMs: 60_000,
    });

    const body = await parseJsonBody(request, joinQuizRequestSchema);

    let uid: string | null = null;
    const cookieStore = await cookies();
    const existingCookie = cookieStore.get(STUDENT_SESSION_COOKIE)?.value;
    if (existingCookie) {
      try {
        const verified = verifyStudentToken(existingCookie);
        uid = verified.uid;
      } catch {
        uid = null;
      }
    }
    if (!uid) {
      uid = crypto.randomUUID();
    }

    await enforceRateLimit({
      key: `join:uid:${uid}`,
      limit: 20,
      windowMs: 60_000,
    });

    const result = await joinQuizWithToken(uid, body, {
      skipLeaderboardRefresh: true,
    });
    after(() =>
      refreshLiveLeaderboardIfVisible(result.quizId, result.runId, {
        minIntervalMs: MIN_LIVE_REFRESH_FALLBACK_MS,
      }),
    );
    const studentToken = signStudentToken({
      uid,
      quizId: result.quizId,
      runId: result.runId,
      publicStudentId: result.publicStudentId,
    });

    cookieStore.set(STUDENT_SESSION_COOKIE, studentToken, {
      maxAge: 24 * 60 * 60,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
    });

    return jsonOk({ ...result, studentToken });
  } catch (err) {
    return handleApiError(err);
  }
}
