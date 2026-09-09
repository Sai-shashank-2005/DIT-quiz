"use server";

import { adminDb } from "@/lib/firebase-admin";
import { scoreSchema } from "@/lib/schemas";

export async function submitScore(data: {
  eventId: string;
  participantId: string;
  judgeName: string;
  stageId: string;
  criteriaScores: Record<string, number>;
  feedback?: string;
}) {
  const parsed = scoreSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.message };
  }

  const {
    participantId,
    judgeName,
    stageId,
    criteriaScores,
    feedback,
  } = parsed.data;
  
  let total = 0;
  for (const score of Object.values(criteriaScores) as number[]) {
    total += score;
  }

  const scoreId = `${judgeName.toLowerCase().replace(/\s+/g, "-")}_${stageId}_${participantId}`;

  await adminDb
    .collection("events")
    .doc(data.eventId)
    .collection("scores")
    .doc(scoreId)
    .set({
      participantId,
      judgeName,
      stageId,
      criteriaScores,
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
  stageId: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { eventId, participantId, judgeName, stageId } = data;

    const scoreId = `${judgeName.toLowerCase().replace(/\s+/g, "-")}_${stageId}_${participantId}`;

    await adminDb
      .collection("events")
      .doc(eventId)
      .collection("scores")
      .doc(scoreId)
      .set({
        participantId,
        judgeName,
        stageId,
        criteriaScores: {},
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
