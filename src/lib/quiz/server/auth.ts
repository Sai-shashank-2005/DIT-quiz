import "server-only";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase-admin";
import { AppError } from "@/lib/quiz/server/http";

export const ADMIN_SESSION_COOKIE = "quiz_admin_session";
export const ADMIN_SESSION_EXPIRY_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

export interface AdminSession {
  uid: string;
  email: string | null;
}

export interface StudentAuth {
  uid: string;
  isAnonymous: boolean;
}

export async function createAdminSessionCookie(idToken: string): Promise<string> {
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken, true);
  } catch {
    throw new AppError("UNAUTHENTICATED", "Invalid or expired sign-in token");
  }

  if (decoded.admin !== true) {
    throw new AppError(
      "FORBIDDEN",
      "Admin privileges are required to sign in",
    );
  }

  try {
    return await adminAuth.createSessionCookie(idToken, {
      expiresIn: ADMIN_SESSION_EXPIRY_MS,
    });
  } catch {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Could not create admin session",
    );
  }
}

export async function setAdminSessionCookie(sessionCookie: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, sessionCookie, {
    maxAge: Math.floor(ADMIN_SESSION_EXPIRY_MS / 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    sameSite: "lax",
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_SESSION_COOKIE);
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!sessionCookie) return null;

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    if (decoded.admin !== true) return null;
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
    };
  } catch {
    return null;
  }
}

export async function requireAdminSession(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    throw new AppError("UNAUTHENTICATED", "Admin authentication required");
  }
  return session;
}

export function requireOriginCheck(request: Request): void {
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const hostHeader = request.headers.get("host");
  const appBaseUrl = process.env.APP_BASE_URL?.trim();

  const allowedOrigins = new Set<string>();
  if (appBaseUrl) {
    try {
      allowedOrigins.add(new URL(appBaseUrl).origin);
    } catch {
      // Ignore malformed APP_BASE_URL
    }
  }
  if (hostHeader) {
    const proto = request.headers.get("x-forwarded-proto") || "http";
    allowedOrigins.add(`${proto}://${hostHeader}`);
    allowedOrigins.add(`https://${hostHeader}`);
    allowedOrigins.add(`http://${hostHeader}`);
  }

  let candidateOrigin: string | null = null;
  if (originHeader) {
    candidateOrigin = originHeader;
  } else if (refererHeader) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      throw new AppError("FORBIDDEN", "Invalid request referer");
    }
  }

  // Require matching Origin/Referer on browser cookie-authenticated mutations
  if (!candidateOrigin || !allowedOrigins.has(candidateOrigin)) {
    throw new AppError("FORBIDDEN", "Cross-origin request rejected");
  }
}

export async function requireStudentAuth(
  request: Request,
): Promise<StudentAuth> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError("UNAUTHENTICATED", "Missing student authorization token");
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new AppError("UNAUTHENTICATED", "Missing student authorization token");
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, true);
    return {
      uid: decoded.uid,
      isAnonymous: decoded.firebase?.sign_in_provider === "anonymous",
    };
  } catch {
    throw new AppError(
      "UNAUTHENTICATED",
      "Invalid or expired student session token",
    );
  }
}
