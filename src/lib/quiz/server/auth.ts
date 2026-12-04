import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin, getSupabaseAnonServer } from "@/lib/supabase/admin";
import { AppError } from "@/lib/quiz/server/http";
import {
  STUDENT_SESSION_COOKIE,
  verifyStudentToken,
} from "@/lib/quiz/server/student-token";

export const ADMIN_SESSION_COOKIE = "quiz_admin_session";
export const ADMIN_SESSION_EXPIRY_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

export interface AdminSession {
  uid: string;
  email: string | null;
}

export interface StudentAuth {
  uid: string;
  isAnonymous: boolean;
  quizId?: string;
  runId?: string;
}

interface AdminCookiePayload {
  uid: string;
  email: string | null;
  admin: true;
  exp: number;
}

function getAdminSigningSecret(): string {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) return serviceKey;
  if (process.env.NODE_ENV !== "production") {
    return "dev-local-admin-secret";
  }
  throw new Error(
    "Missing ADMIN_SESSION_SECRET or SUPABASE_SERVICE_ROLE_KEY for admin sessions.",
  );
}

function signAdminSessionCookie(uid: string, email: string | null): string {
  const payload: AdminCookiePayload = {
    uid,
    email,
    admin: true,
    exp: Date.now() + ADMIN_SESSION_EXPIRY_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = crypto
    .createHmac("sha256", getAdminSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export async function createAdminSessionCookieFromPassword(
  email: string,
  password: string,
): Promise<string> {
  const anon = getSupabaseAnonServer();
  const { data, error } = await anon.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    throw new AppError("UNAUTHENTICATED", "Invalid email or password");
  }

  if (data.user.app_metadata?.admin !== true) {
    throw new AppError(
      "FORBIDDEN",
      "Admin privileges are required to sign in",
    );
  }

  return signAdminSessionCookie(data.user.id, data.user.email ?? null);
}

export async function createAdminSessionCookie(
  accessToken: string,
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(accessToken);

  if (error || !data.user) {
    throw new AppError("UNAUTHENTICATED", "Invalid or expired sign-in token");
  }

  if (data.user.app_metadata?.admin !== true) {
    throw new AppError(
      "FORBIDDEN",
      "Admin privileges are required to sign in",
    );
  }

  return signAdminSessionCookie(data.user.id, data.user.email ?? null);
}

export async function setAdminSessionCookie(
  sessionCookie: string,
): Promise<void> {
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

  const parts = sessionCookie.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getAdminSigningSecret())
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as AdminCookiePayload;

    if (
      !decoded ||
      decoded.admin !== true ||
      typeof decoded.uid !== "string" ||
      typeof decoded.exp !== "number" ||
      decoded.exp < Date.now()
    ) {
      return null;
    }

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

  if (!candidateOrigin || !allowedOrigins.has(candidateOrigin)) {
    throw new AppError("FORBIDDEN", "Cross-origin request rejected");
  }
}

export async function requireStudentAuth(
  request: Request,
): Promise<StudentAuth> {
  const authHeader = request.headers.get("authorization");
  let token =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : "";

  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(STUDENT_SESSION_COOKIE)?.value?.trim() ?? "";
  }

  if (!token) {
    throw new AppError("UNAUTHENTICATED", "Missing student authorization token");
  }

  const verified = verifyStudentToken(token);
  return {
    uid: verified.uid,
    isAnonymous: true,
    quizId: verified.quizId,
    runId: verified.runId,
  };
}
