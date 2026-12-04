import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { OptionId } from "@/lib/quiz/schemas";
import { AppError } from "@/lib/quiz/server/http";

export interface CachedPublishedQuestion {
  id: string;
  prompt: string;
  options: Array<{ id: OptionId; text: string }>;
  correctOptionId: OptionId;
  durationSec: number | null;
  points: number | null;
  explanation: string | null;
}

export interface CachedPublishedVersion {
  orderedQuestionIds: string[];
  questionsById: Map<string, CachedPublishedQuestion>;
}

const MAX_CACHED_VERSIONS = 50;
const versionCache = new Map<string, CachedPublishedVersion>();

export async function getCachedPublishedVersion(
  quizId: string,
  versionId: string,
): Promise<CachedPublishedVersion> {
  const cacheKey = `${quizId}:${versionId}`;
  const cached = versionCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const supabase = getSupabaseAdmin();
  const [{ data: versionRow, error: vErr }, { data: questionRows, error: qErr }] =
    await Promise.all([
      supabase
        .from("quiz_versions")
        .select("ordered_question_ids")
        .eq("id", versionId)
        .eq("quiz_id", quizId)
        .maybeSingle(),
      supabase
        .from("quiz_version_questions")
        .select("*")
        .eq("version_id", versionId)
        .eq("quiz_id", quizId)
        .order("sort_order", { ascending: true }),
    ]);

  if (vErr || qErr) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Could not load published quiz version",
    );
  }
  if (!versionRow) {
    throw new AppError("NOT_FOUND", "Published quiz version not found");
  }

  const orderedQuestionIds =
    (versionRow.ordered_question_ids as string[]) ?? [];
  const questionsById = new Map<string, CachedPublishedQuestion>();

  for (const q of questionRows ?? []) {
    questionsById.set(q.id as string, {
      id: q.id as string,
      prompt: q.prompt as string,
      options: (q.options as Array<{ id: OptionId; text: string }>) ?? [],
      correctOptionId: q.correct_option_id as OptionId,
      durationSec: typeof q.duration_sec === "number" ? q.duration_sec : null,
      points: typeof q.points === "number" ? q.points : null,
      explanation: (q.explanation as string | null) ?? null,
    });
  }

  const entry: CachedPublishedVersion = { orderedQuestionIds, questionsById };
  if (versionCache.size >= MAX_CACHED_VERSIONS) {
    const firstKey = versionCache.keys().next().value;
    if (firstKey) versionCache.delete(firstKey);
  }
  versionCache.set(cacheKey, entry);

  return entry;
}
