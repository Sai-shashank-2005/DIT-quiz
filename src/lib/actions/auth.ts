"use server";

import {
  clearAdminSessionCookie,
  getAdminSession,
} from "@/lib/quiz/server/auth";

export async function verifySession(): Promise<boolean> {
  const session = await getAdminSession();
  return session !== null;
}

export async function getSessionUid(): Promise<string | null> {
  const session = await getAdminSession();
  return session?.uid ?? null;
}

export async function clearSession() {
  await clearAdminSessionCookie();
  return { success: true };
}
