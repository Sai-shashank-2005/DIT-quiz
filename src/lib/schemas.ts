import { z } from "zod";

export const scoreSchema = z.object({
  participantId: z.string().min(1, "Participant is required"),
  judgeName: z.string().min(1, "Judge name is required").max(500),
  criteriaA: z.number().int().min(1).max(5),
  criteriaB: z.number().int().min(1).max(5),
  criteriaC: z.number().int().min(1).max(5),
  criteriaD: z.number().int().min(1).max(5),
  criteriaE: z.number().int().min(1).max(5),
  feedback: z.string().max(500).optional().default(""),
});

// Score level labels
export const SCORE_LEVELS = {
  1: "Developing",
  2: "Developing",
  3: "Competent",
  4: "Advanced",
  5: "Advanced",
} as const;

export function getScoreLevel(score: number): string {
  return SCORE_LEVELS[score as keyof typeof SCORE_LEVELS] || "";
}

// Ribbon types based on total score (out of 20)
// Outstanding: 20-25, Achievement: 10-19, Participation: 1-9
export const RIBBONS = {
  outstanding: {
    label: "Outstanding",
    emoji: "🏆",
    range: "20 – 25",
    color: "text-yellow-600",
    bg: "bg-yellow-50",
    border: "border-yellow-200",
  },
  achievement: {
    label: "Achievement",
    emoji: "⭐",
    range: "10 – 19",
    color: "text-blue-600",
    bg: "bg-blue-50",
    border: "border-blue-200",
  },
  participation: {
    label: "Participation",
    emoji: "🎗️",
    range: "1 – 9",
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
  },
} as const;

export type RibbonType = keyof typeof RIBBONS;

export function assignRibbon(avgTotal: number): RibbonType {
  if (avgTotal >= 20) return "outstanding";
  if (avgTotal >= 10) return "achievement";
  return "participation";
}

// Scoring rubric for judge acknowledgment
export const SCORING_RUBRIC = {
  categories: [
    {
      name: "Criteria A",
      advanced: "Advanced A",
      competent: "Competent A",
      developing: "Developing A",
    },
    {
      name: "Criteria B",
      advanced: "Advanced B",
      competent: "Competent B",
      developing: "Developing B",
    },
    {
      name: "Criteria C",
      advanced: "Advanced C",
      competent: "Competent C",
      developing: "Developing C",
    },
    {
      name: "Criteria D",
      advanced: "Advanced D",
      competent: "Competent D",
      developing: "Developing D",
    },
    {
      name: "Criteria E",
      advanced: "Advanced E",
      competent: "Competent E",
      developing: "Developing E",
    },
  ],
  scale: {
    advanced: "4 or 5",
    competent: "3",
    developing: "1 or 2",
  },
} as const;

export const eventSchema = z.object({
  name: z.string().min(1, "Event name is required").max(200),
  date: z.string().min(1, "Date is required"),
});

export const participantSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  projectTitle: z.string().max(1000).optional().default(""),
  type: z.enum(["individual", "team"]).default("individual"),
  members: z.array(z.string().max(500)).max(10).optional().default([]),
  projectCategory: z.string().max(500).optional().default(""),
});

export type ScoreInput = z.infer<typeof scoreSchema>;
export type EventInput = z.infer<typeof eventSchema>;
export type ParticipantInput = z.infer<typeof participantSchema>;
