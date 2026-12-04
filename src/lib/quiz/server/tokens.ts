import "server-only";
import crypto from "node:crypto";

const LOCAL_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

const DEPLOYED_APP_URL = "https://dit-quiz-lovat.vercel.app";

export function isLocalOrigin(urlString: string): boolean {
  try {
    const { hostname } = new URL(urlString);
    return LOCAL_HOSTNAMES.has(hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function getOriginFromHeaders(headersList: {
  get(name: string): string | null;
}): string | undefined {
  const forwardedHost = headersList
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || headersList.get("host")?.trim();
  if (!host) return undefined;

  const forwardedProto = headersList
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const proto =
    forwardedProto || (isLocalOrigin(`http://${host}`) ? "http" : "https");
  return `${proto}://${host}`;
}

export function resolveJoinBaseUrl(originFallback?: string): string {
  const configured = process.env.APP_BASE_URL?.trim();
  const fallback = originFallback?.trim();
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
    : undefined;
  const vercelUrl = process.env.VERCEL_URL?.trim()
    ? `https://${process.env.VERCEL_URL.trim()}`
    : undefined;

  if (configured && !isLocalOrigin(configured)) {
    return configured.replace(/\/+$/, "");
  }
  if (fallback && !isLocalOrigin(fallback)) {
    return fallback.replace(/\/+$/, "");
  }
  if (vercelProd) {
    return vercelProd.replace(/\/+$/, "");
  }
  if (vercelUrl) {
    return vercelUrl.replace(/\/+$/, "");
  }
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    return DEPLOYED_APP_URL;
  }
  return (configured || fallback || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
}

export function normalizeJoinUrl(
  storedJoinUrl: string,
  originFallback?: string,
): string {
  const trimmed = storedJoinUrl.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const resolvedBase = resolveJoinBaseUrl(originFallback);
    if (isLocalOrigin(trimmed) && !isLocalOrigin(resolvedBase)) {
      return `${resolvedBase}${parsed.pathname}${parsed.search}`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

export function generateJoinToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashJoinToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function buildJoinUrl(token: string, originFallback?: string): string {
  const cleanBase = resolveJoinBaseUrl(originFallback);
  return `${cleanBase}/join/${token}`;
}
