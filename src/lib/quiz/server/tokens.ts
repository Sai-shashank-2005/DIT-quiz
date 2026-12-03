import "server-only";
import crypto from "node:crypto";

export function generateJoinToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashJoinToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function buildJoinUrl(token: string, originFallback?: string): string {
  const base =
    process.env.APP_BASE_URL?.trim() ||
    originFallback?.trim() ||
    "http://localhost:3000";
  const cleanBase = base.replace(/\/+$/, "");
  return `${cleanBase}/join/${token}`;
}
