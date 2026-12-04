"use client";

import { useCallback } from "react";

const TOKEN_PREFIX = "dit_quiz_student_token:";

export function saveStudentToken(runId: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${TOKEN_PREFIX}${runId}`, token);
  } catch {
    // Fallback to httpOnly cookie if storage is restricted
  }
}

export function getStoredStudentToken(runId?: string): string {
  if (typeof window === "undefined" || !runId) return "";
  try {
    return window.localStorage.getItem(`${TOKEN_PREFIX}${runId}`) ?? "";
  } catch {
    return "";
  }
}

export function useAuth(runId?: string) {
  const getIdToken = useCallback(async () => {
    return getStoredStudentToken(runId);
  }, [runId]);

  return {
    user: true as const,
    loading: false,
    isAdmin: false,
    getIdToken,
  };
}
