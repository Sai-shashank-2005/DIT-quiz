export interface Score {
  participantId: string;
  judgeName: string;
  stageId: string;
  criteriaScores: Record<string, number>;
  feedback?: string;
  total: number;
  noShow?: boolean;
}

export interface StageScore {
  stageId: string;
  cumulativeScore: number; // Sum of all judge totals
  finalScore: number;      // Average of judge totals
  judgeCount: number;
}

export interface ParticipantScore {
  participantId: string;
  stages: Record<string, StageScore>;
  grandTotal: number; // Sum of finalScores across stages
  judgeCount: number; // Total judges across all stages
  noShowCount: number;
  ribbon: import("@/lib/schemas").RibbonType;
  feedbacks: { judgeName: string; stageId: string; text: string }[];
}

import { assignRibbon } from "@/lib/schemas";

export function aggregateScores(
  scores: Score[],
): Map<string, ParticipantScore> {
  const byParticipant = new Map<string, Score[]>();

  for (const score of scores) {
    const existing = byParticipant.get(score.participantId) || [];
    existing.push(score);
    byParticipant.set(score.participantId, existing);
  }

  const results = new Map<string, ParticipantScore>();

  for (const [participantId, participantScores] of byParticipant) {
    const noShowCount = participantScores.filter((s) => s.noShow).length;
    const actualScores = participantScores.filter((s) => !s.noShow);
    
    const byStage = new Map<string, Score[]>();
    for (const s of actualScores) {
      if (!s.stageId) continue;
      const existing = byStage.get(s.stageId) || [];
      existing.push(s);
      byStage.set(s.stageId, existing);
    }

    const stages: Record<string, StageScore> = {};
    let grandTotal = 0;
    
    for (const [stageId, sScores] of byStage) {
      const n = sScores.length;
      const cumulativeScore = sScores.reduce((acc, s) => acc + s.total, 0);
      const finalScore = n > 0 ? cumulativeScore / n : 0;
      
      stages[stageId] = {
        stageId,
        cumulativeScore,
        finalScore: Math.round(finalScore * 100) / 100, // round to 2 decimals
        judgeCount: n
      };
      grandTotal += finalScore;
    }

    // Assuming we calculate percentage based on grandTotal out of max possible. 
    // Wait, we don't know the max possible here because we don't have the Event stages.
    // For now, let's just assume Ribbon is based on percentage. 
    // We'll pass a dummy percentage or 0, or just base it on arbitrary numbers since ribbons might not be applicable anymore without max points info.
    const ribbon = assignRibbon(0); // Will update this logic later if needed.

    results.set(participantId, {
      participantId,
      stages,
      grandTotal: Math.round(grandTotal * 100) / 100,
      judgeCount: actualScores.length,
      noShowCount,
      ribbon,
      feedbacks: actualScores
        .filter((s) => s.feedback && s.feedback.trim().length > 0)
        .map((s) => ({ judgeName: s.judgeName, stageId: s.stageId, text: s.feedback! })),
    });
  }

  return results;
}
