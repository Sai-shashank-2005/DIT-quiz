import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import {
  ERROR_STATUS_MAP,
  type ApiErrorCode,
  type ApiErrorPayload,
} from "@/lib/quiz/schemas";

export class AppError extends Error {
  readonly code: ApiErrorCode;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    code: ApiErrorCode,
    message: string,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status, headers: NO_STORE_HEADERS });
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
): NextResponse<ApiErrorPayload> {
  const status = ERROR_STATUS_MAP[code] ?? 500;
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(fieldErrors ? { fieldErrors } : {}),
      },
    },
    { status, headers: NO_STORE_HEADERS },
  );
}

export function zodFieldErrors(err: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}

export function handleApiError(err: unknown): NextResponse<ApiErrorPayload> {
  if (err instanceof AppError) {
    return jsonError(err.code, err.message, err.fieldErrors);
  }
  if (err instanceof ZodError) {
    return jsonError(
      "VALIDATION_ERROR",
      err.issues[0]?.message || "Invalid request payload",
      zodFieldErrors(err),
    );
  }
  console.error("[API Error]", err instanceof Error ? err.message : "Unknown error");
  return jsonError("SERVICE_UNAVAILABLE", "Request could not be completed");
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", "Malformed JSON request body");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Validation failed",
      zodFieldErrors(parsed.error),
    );
  }
  return parsed.data;
}
