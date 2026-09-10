import { z } from "zod";

export const criterionSchema = z.object({
  id: z.string(),
  name: z.string(),
  maxPoints: z.number().int().min(1),
});

export const stageSchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean().default(false),
  criteria: z.array(criterionSchema).default([]),
});

export type Criterion = z.infer<typeof criterionSchema>;
export type Stage = z.infer<typeof stageSchema>;

export const scoreSchema = z.object({
  participantId: z.string().min(1, "Participant is required"),
  judgeName: z.string().min(1, "Judge name is required").max(500),
  stageId: z.string().min(1, "Stage is required"),
  criteriaScores: z.record(z.string(), z.number().int().min(0)),
  feedback: z.string().max(500).optional().default(""),
});

// Ribbons can be based on Grand Total percentage, but we'll remove ranges and make it simple.
// Outstanding: > 80%, Achievement: 50-80%, Participation: < 50%
export const RIBBONS = {
  outstanding: {
    label: "Outstanding",
    emoji: "🏆",
    color: "text-yellow-600",
    bg: "bg-yellow-50",
    border: "border-yellow-200",
  },
  achievement: {
    label: "Achievement",
    emoji: "⭐",
    color: "text-blue-600",
    bg: "bg-blue-50",
    border: "border-blue-200",
  },
  participation: {
    label: "Participation",
    emoji: "🎗️",
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
  },
} as const;

export type RibbonType = keyof typeof RIBBONS;

export function assignRibbon(percentage: number): RibbonType {
  if (percentage >= 80) return "outstanding";
  if (percentage >= 50) return "achievement";
  return "participation";
}

export const eventSchema = z.object({
  name: z.string().min(1, "Event name is required").max(200),
  date: z.string().min(1, "Date is required"),
  stages: z.array(stageSchema).optional().default([]),
});

export const participantSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  projectTitle: z.string().max(1000).optional().default(""),
  type: z.enum(["individual", "team"]).default("individual"),
  members: z.array(z.string().max(500)).max(10).optional().default([]),
  projectCategory: z.string().max(500).optional().default(""),
  registrationNumber: z.string().max(100).optional().default(""),
  description: z.string().max(5000).optional().default(""),
  summary: z.string().max(5000).optional().default(""),
});

export type ScoreInput = z.infer<typeof scoreSchema>;
export type EventInput = z.infer<typeof eventSchema>;
export type ParticipantInput = z.infer<typeof participantSchema>;
