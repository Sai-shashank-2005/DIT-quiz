"use server";

import { adminDb } from "@/lib/firebase-admin";
import { scoreSchema } from "@/lib/schemas";

export async function submitScore(data: {
  eventId: string;
  participantId: string;
  judgeName: string;
  criteriaA: number;
  criteriaB: number;
  criteriaC: number;
  criteriaD: number;
  criteriaE: number;
  feedback?: string;
}) {
  const parsed = scoreSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.message };
  }

  const {
    participantId,
    judgeName,
    criteriaA,
    criteriaB,
    criteriaC,
    criteriaD,
    criteriaE,
    feedback,
  } = parsed.data;
  const total = criteriaA + criteriaB + criteriaC + criteriaD + criteriaE;

  const scoreId = `${judgeName.toLowerCase().replace(/\s+/g, "-")}_${participantId}`;

  await adminDb
    .collection("events")
    .doc(data.eventId)
    .collection("scores")
    .doc(scoreId)
    .set({
      participantId,
      judgeName,
      criteriaA,
      criteriaB,
      criteriaC,
      criteriaD,
      criteriaE,
      feedback: feedback || "",
      total,
      submittedAt: new Date().toISOString(),
    });

  return { success: true };
}

export async function markNoShow(data: {
  eventId: string;
  participantId: string;
  judgeName: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { eventId, participantId, judgeName } = data;

    const scoreId = `${judgeName.toLowerCase().replace(/\s+/g, "-")}_${participantId}`;

    await adminDb
      .collection("events")
      .doc(eventId)
      .collection("scores")
      .doc(scoreId)
      .set({
        participantId,
        judgeName,
        criteriaA: 0,
        criteriaB: 0,
        criteriaC: 0,
        criteriaD: 0,
        criteriaE: 0,
        feedback: "",
        total: 0,
        noShow: true,
        submittedAt: new Date().toISOString(),
      });

    return { success: true };
  } catch {
    return { error: "Failed to mark no show" };
  }
}
