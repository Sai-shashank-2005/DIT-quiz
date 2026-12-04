import "server-only";
import crypto from "node:crypto";
import { AppError } from "@/lib/quiz/server/http";

export const STUDENT_SESSION_COOKIE = "quiz_student_session";
const STUDENT_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export interface StudentTokenPayload {
  uid: string;
  quizId: string;
  runId: string;
  publicStudentId: string;
  exp: number;
}

function getSigningSecret(): string {
  const explicit = process.env.STUDENT_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) return serviceKey;
  if (process.env.NODE_ENV !== "production") {
    return "dev-local-student-secret";
  }
  throw new Error(
    "Missing STUDENT_SESSION_SECRET or SUPABASE_SERVICE_ROLE_KEY for signing student tokens.",
  );
}

export function signStudentToken(
  payload: Omit<StudentTokenPayload, "exp">,
): string {
  const full: StudentTokenPayload = {
    ...payload,
    exp: Date.now() + STUDENT_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString(
    "base64url",
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyStudentToken(token: string): StudentTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Invalid or expired student session token",
    );
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Invalid or expired student session token",
    );
  }

  let parsed: StudentTokenPayload;
  try {
    parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as StudentTokenPayload;
  } catch {
    throw new AppError(
      "UNAUTHENTICATED",
      "Invalid or expired student session token",
    );
  }

  if (
    !parsed ||
    typeof parsed.uid !== "string" ||
    typeof parsed.quizId !== "string" ||
    typeof parsed.runId !== "string" ||
    typeof parsed.exp !== "number" ||
    parsed.exp < Date.now()
  ) {
    throw new AppError(
      "UNAUTHENTICATED",
      "Invalid or expired student session token",
    );
  }

  return parsed;
}
