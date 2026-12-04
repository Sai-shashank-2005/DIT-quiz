import { z } from "zod";

export const OPTION_IDS = ["A", "B", "C", "D"] as const;
export type OptionId = (typeof OPTION_IDS)[number];

export const optionIdSchema = z.enum(OPTION_IDS);

export const teamNumberSchema = z
  .number()
  .int("Team number must be a whole number")
  .min(1, "Team number must be between 1 and 10")
  .max(10, "Team number must be between 1 and 10");

export const TEAM_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const quizStatusSchema = z.enum(["draft", "published", "archived"]);
export type QuizStatus = z.infer<typeof quizStatusSchema>;

export const rankingModeSchema = z.enum(["average", "sum"]);
export type RankingMode = z.infer<typeof rankingModeSchema>;

export const showCorrectnessSchema = z.enum(["after_close", "after_end"]);
export type ShowCorrectness = z.infer<typeof showCorrectnessSchema>;

export const pacingModeSchema = z.enum(["self_paced", "host_paced"]);
export type PacingMode = z.infer<typeof pacingModeSchema>;

export const scoringModeSchema = z.enum(["time_weighted", "fixed"]);
export type ScoringMode = z.infer<typeof scoringModeSchema>;

export const runStateSchema = z.enum([
  "lobby",
  "question_open",
  "question_closed",
  "ended",
  "cancelled",
]);
export type RunState = z.infer<typeof runStateSchema>;

export const leaderboardModeSchema = z.enum(["hidden", "live", "final"]);
export type LeaderboardMode = z.infer<typeof leaderboardModeSchema>;

export const controlActionSchema = z.enum([
  "start",
  "closeQuestion",
  "nextQuestion",
  "end",
  "cancel",
  "setLeaderboardMode",
]);
export type ControlAction = z.infer<typeof controlActionSchema>;

export const teamNamesSchema = z
  .record(z.string(), z.string().trim().min(1).max(60))
  .refine(
    (map) =>
      Object.keys(map).every((key) => {
        const n = Number(key);
        return Number.isInteger(n) && n >= 1 && n <= 10 && String(n) === key;
      }),
    "Team names map keys must be '1' through '10'",
  )
  .default({});

export function buildDefaultTeamNames(
  custom?: Record<string, string> | null,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const num of TEAM_NUMBERS) {
    const key = String(num);
    const val = custom?.[key]?.trim();
    result[key] = val && val.length > 0 ? val : `Team ${num}`;
  }
  return result;
}

export const quizSettingsSchema = z.object({
  defaultDurationSec: z.number().int().min(5).max(300).default(30),
  defaultPoints: z.number().int().min(1).max(10000).default(100),
  rankingMode: rankingModeSchema.default("average"),
  teamNames: teamNamesSchema,
  showCorrectness: showCorrectnessSchema.default("after_end"),
  pacingMode: pacingModeSchema.default("self_paced"),
  scoringMode: scoringModeSchema.default("time_weighted"),
  allowLateJoin: z.literal(false).default(false),
});
export type QuizSettings = z.infer<typeof quizSettingsSchema>;

export const questionOptionSchema = z.object({
  id: optionIdSchema,
  text: z.string().trim().min(1, "Option text is required").max(300),
});
export type QuestionOption = z.infer<typeof questionOptionSchema>;

export function normalizeOptionText(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export const questionInputSchema = z
  .object({
    id: z.string().trim().min(1).max(128).optional(),
    prompt: z.string().trim().min(1, "Question prompt is required").max(1000),
    options: z
      .array(questionOptionSchema)
      .length(4, "Exactly 4 options (A, B, C, D) are required"),
    correctOptionId: optionIdSchema,
    durationSec: z.number().int().min(5).max(300).nullable().optional(),
    points: z.number().int().min(1).max(10000).nullable().optional(),
    explanation: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((q, ctx) => {
    const ids = q.options.map((o) => o.id);
    const expectedIds = [...OPTION_IDS];
    if (ids.length !== 4 || !expectedIds.every((id, idx) => ids[idx] === id)) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Options must be ordered A, B, C, D",
      });
    }
    const seen = new Set<string>();
    for (let i = 0; i < q.options.length; i++) {
      const norm = normalizeOptionText(q.options[i].text);
      if (seen.has(norm)) {
        ctx.addIssue({
          code: "custom",
          path: ["options", i, "text"],
          message: "All four options must have distinct text",
        });
      }
      seen.add(norm);
    }
  });
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const createQuizRequestSchema = z.object({
  title: z.string().trim().min(1, "Quiz title is required").max(120),
  settings: quizSettingsSchema.optional(),
});

export const updateQuizRequestSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  settings: quizSettingsSchema.optional(),
  expectedRevision: z.number().int().min(0),
});

export const updateQuestionsRequestSchema = z.object({
  questions: z.array(questionInputSchema).min(1).max(500),
  expectedRevision: z.number().int().min(0),
});

export const importCommitRequestSchema = z.object({
  previewId: z.string().trim().min(1).max(128),
  checksum: z.string().trim().min(16).max(128),
  mode: z.enum(["append", "replace"]),
});

export const publishQuizRequestSchema = z.object({
  draftVersionId: z.string().trim().min(1).max(128).optional(),
  expectedRevision: z.number().int().min(0),
});

export const createRunRequestSchema = z.object({
  versionId: z.string().trim().min(1).max(128),
});

export const controlRunRequestSchema = z
  .object({
    action: controlActionSchema,
    expectedRevision: z.number().int().min(0),
    requestId: z.string().uuid(),
    mode: leaderboardModeSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === "setLeaderboardMode" && !data.mode) {
      ctx.addIssue({
        code: "custom",
        path: ["mode"],
        message: "Leaderboard mode is required for setLeaderboardMode",
      });
    }
  });

export const patchRosterStudentSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  teamNumber: teamNumberSchema.optional(),
  status: z.enum(["active", "removed"]).optional(),
});

export const joinQuizRequestSchema = z.object({
  token: z.string().trim().min(16, "Invalid join token").max(256),
  displayName: z.string().trim().min(1, "Display name is required").max(80),
  teamNumber: teamNumberSchema,
  acknowledgedRules: z.literal(true, {
    message: "You must acknowledge the quiz rules",
  }),
});

export const submitAnswerRequestSchema = z.object({
  roundId: z.string().trim().min(1).max(128),
  selectedOptionId: optionIdSchema,
  requestId: z.string().uuid(),
});

export const advanceQuestionRequestSchema = z.object({
  roundId: z.string().trim().min(1).max(128),
});

export const adminSessionRequestSchema = z.union([
  z.object({
    email: z.string().trim().email("Valid admin email is required"),
    password: z.string().min(1, "Password is required").max(512),
  }),
  z.object({
    idToken: z.string().min(10, "ID token is required").max(8192),
  }),
]);

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "QUIZ_CLOSED"
  | "DEADLINE_PASSED"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE";

export const ERROR_STATUS_MAP: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  QUIZ_CLOSED: 409,
  DEADLINE_PASSED: 409,
  RATE_LIMITED: 429,
  SERVICE_UNAVAILABLE: 503,
};

export interface ApiErrorPayload {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}
