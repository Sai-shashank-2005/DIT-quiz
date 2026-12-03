import "server-only";
import { AppError } from "@/lib/quiz/server/http";

interface RateBucket {
  count: number;
  resetAt: number;
}

const localBuckets = new Map<string, RateBucket>();

function checkLocalRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = localBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const next: RateBucket = { count: 1, resetAt: now + windowMs };
    localBuckets.set(key, next);
    return { allowed: true, remaining: limit - 1, resetAt: next.resetAt };
  }
  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }
  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export async function enforceRateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<void> {
  const { key, limit, windowMs } = options;
  const backendUrl = process.env.RATE_LIMIT_BACKEND_URL?.trim();

  if (backendUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(backendUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, limit, windowMs }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as { allowed?: boolean };
        if (data.allowed === false) {
          throw new AppError(
            "RATE_LIMITED",
            "Too many requests. Please wait a moment and try again.",
          );
        }
        return;
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      // Fallback to in-memory limiter if external backend is unreachable
    }
  }

  const result = checkLocalRateLimit(key, limit, windowMs);
  if (!result.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many requests. Please wait a moment and try again.",
    );
  }
}
