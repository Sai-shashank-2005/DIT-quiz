import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildJoinUrl,
  getOriginFromHeaders,
  normalizeJoinUrl,
  resolveJoinBaseUrl,
} from "@/lib/quiz/server/tokens";

describe("Quiz join URL token helpers", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("extracts origin from forwarded headers before host header", () => {
    const headers = new Headers({
      host: "internal:3000",
      "x-forwarded-host": "dit-quiz-lovat.vercel.app",
      "x-forwarded-proto": "https",
    });
    expect(getOriginFromHeaders(headers)).toBe(
      "https://dit-quiz-lovat.vercel.app",
    );
  });

  it("prefers non-local request origin over localhost APP_BASE_URL", () => {
    process.env.APP_BASE_URL = "http://localhost:3000";
    expect(resolveJoinBaseUrl("https://dit-quiz-lovat.vercel.app")).toBe(
      "https://dit-quiz-lovat.vercel.app",
    );
    expect(buildJoinUrl("abc123", "https://dit-quiz-lovat.vercel.app")).toBe(
      "https://dit-quiz-lovat.vercel.app/join/abc123",
    );
  });

  it("prefers explicit non-local APP_BASE_URL over origin fallback", () => {
    process.env.APP_BASE_URL = "https://quiz.dit.edu/";
    expect(buildJoinUrl("abc123", "https://dit-quiz-lovat.vercel.app")).toBe(
      "https://quiz.dit.edu/join/abc123",
    );
  });

  it("rewrites stored localhost join URLs to the live deployment origin", () => {
    delete process.env.APP_BASE_URL;
    expect(
      normalizeJoinUrl(
        "http://localhost:3000/join/tok_123",
        "https://dit-quiz-lovat.vercel.app",
      ),
    ).toBe("https://dit-quiz-lovat.vercel.app/join/tok_123");
  });

  it("falls back to the configured Vercel deployment URL in production", () => {
    delete process.env.APP_BASE_URL;
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    vi.stubEnv("VERCEL", "1");

    expect(resolveJoinBaseUrl("http://localhost:3000")).toBe(
      "https://dit-quiz-lovat.vercel.app",
    );

    vi.unstubAllEnvs();
  });

  it("keeps localhost join URLs when running locally", () => {
    process.env.APP_BASE_URL = "http://localhost:3000";
    delete process.env.VERCEL;
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    vi.stubEnv("NODE_ENV", "development");

    expect(
      normalizeJoinUrl(
        "http://localhost:3000/join/tok_123",
        "http://localhost:3000",
      ),
    ).toBe("http://localhost:3000/join/tok_123");

    vi.unstubAllEnvs();
  });
});
