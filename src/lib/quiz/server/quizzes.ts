import "server-only";
import crypto from "node:crypto";
import { nanoid } from "nanoid";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  quizSettingsSchema,
  questionInputSchema,
  type QuestionInput,
  type QuizSettings,
  type QuizStatus,
} from "@/lib/quiz/schemas";
import {
  parseQuizWorkbookBuffer,
  type ImportRowError,
  type ImportWarning,
  type ParsedImportQuestion,
} from "@/lib/quiz/xlsx-parser";
import { AppError } from "@/lib/quiz/server/http";

export interface QuizRecord {
  id: string;
  title: string;
  ownerUid: string;
  status: QuizStatus;
  revision: number;
  currentVersionId: string | null;
  draftQuestionCount: number;
  settings: QuizSettings;
  createdAt: string;
  updatedAt: string;
}

export interface DraftQuestionRecord extends QuestionInput {
  id: string;
  order: number;
  externalId: string | null;
}

export interface PublishedVersionSummary {
  id: string;
  questionCount: number;
  contentHash: string;
  publishedAt: string;
  createdBy: string;
}

interface QuizRow {
  id: string;
  title: string;
  owner_uid: string;
  status: QuizStatus;
  revision: number;
  current_version_id: string | null;
  draft_question_count: number;
  settings: unknown;
  created_at: string;
  updated_at: string;
}

export function serializeTimestamp(val: unknown): string {
  if (typeof val === "string") return val;
  if (val instanceof Date) return val.toISOString();
  return new Date(0).toISOString();
}

export async function requireOwnedQuiz(
  quizId: string,
  ownerUid: string,
): Promise<QuizRow> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("quizzes")
    .select("*")
    .eq("id", quizId)
    .maybeSingle();

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Database query failed");
  }
  if (!data) {
    throw new AppError("NOT_FOUND", "Quiz not found");
  }
  const row = data as QuizRow;
  if (row.owner_uid !== ownerUid) {
    throw new AppError("FORBIDDEN", "You do not have access to this quiz");
  }
  return row;
}

export async function listAdminQuizzes(ownerUid: string): Promise<QuizRecord[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("quizzes")
    .select("*")
    .eq("owner_uid", ownerUid)
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not list quizzes");
  }

  return ((data as QuizRow[]) ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    ownerUid: d.owner_uid,
    status: d.status,
    revision: d.revision ?? 0,
    currentVersionId: d.current_version_id ?? null,
    draftQuestionCount: d.draft_question_count ?? 0,
    settings: quizSettingsSchema.parse(d.settings ?? {}),
    createdAt: serializeTimestamp(d.created_at),
    updatedAt: serializeTimestamp(d.updated_at),
  }));
}

export async function getAdminQuizDetail(quizId: string, ownerUid: string) {
  const data = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const [draftRes, versionsRes, runsRes] = await Promise.all([
    supabase
      .from("quiz_draft_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("quiz_versions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("published_at", { ascending: false }),
    supabase
      .from("quiz_runs")
      .select("*")
      .eq("quiz_id", quizId)
      .order("created_at", { ascending: false }),
  ]);

  if (draftRes.error || versionsRes.error || runsRes.error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load quiz details");
  }

  const quiz: QuizRecord = {
    id: data.id,
    title: data.title,
    ownerUid: data.owner_uid,
    status: data.status,
    revision: data.revision ?? 0,
    currentVersionId: data.current_version_id ?? null,
    draftQuestionCount: data.draft_question_count ?? 0,
    settings: quizSettingsSchema.parse(data.settings ?? {}),
    createdAt: serializeTimestamp(data.created_at),
    updatedAt: serializeTimestamp(data.updated_at),
  };

  const draftQuestions: DraftQuestionRecord[] = (draftRes.data ?? []).map(
    (q) => ({
      id: q.id as string,
      order: q.sort_order as number,
      externalId: (q.external_id as string | null) ?? null,
      prompt: q.prompt as string,
      options: q.options as QuestionInput["options"],
      correctOptionId: q.correct_option_id as QuestionInput["correctOptionId"],
      durationSec: (q.duration_sec as number | null) ?? null,
      points: (q.points as number | null) ?? null,
      explanation: (q.explanation as string | null) ?? null,
    }),
  );

  const versions: PublishedVersionSummary[] = (versionsRes.data ?? []).map(
    (v) => ({
      id: v.id as string,
      questionCount: v.question_count as number,
      contentHash: v.content_hash as string,
      publishedAt: serializeTimestamp(v.published_at),
      createdBy: v.created_by as string,
    }),
  );

  const runs = (runsRes.data ?? []).map((r) => ({
    id: r.id as string,
    versionId: r.version_id as string,
    state: r.state as string,
    revision: (r.revision as number) ?? 0,
    questionIndex: (r.question_index as number) ?? -1,
    leaderboardMode: (r.leaderboard_mode as string) ?? "hidden",
    createdAt: serializeTimestamp(r.created_at),
    startedAt: r.started_at ? serializeTimestamp(r.started_at) : null,
    endedAt: r.ended_at ? serializeTimestamp(r.ended_at) : null,
  }));

  return { quiz, draftQuestions, versions, runs };
}

export async function createQuiz(
  ownerUid: string,
  input: { title: string; settings?: Partial<QuizSettings> },
): Promise<QuizRecord> {
  const supabase = getSupabaseAdmin();
  const id = nanoid(16);
  const now = new Date().toISOString();
  const settings = quizSettingsSchema.parse(input.settings ?? {});

  const { error } = await supabase.from("quizzes").insert({
    id,
    title: input.title,
    owner_uid: ownerUid,
    status: "draft",
    revision: 0,
    current_version_id: null,
    draft_question_count: 0,
    settings,
    created_at: now,
    updated_at: now,
  });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not create quiz");
  }

  return {
    id,
    title: input.title,
    ownerUid,
    status: "draft",
    revision: 0,
    currentVersionId: null,
    draftQuestionCount: 0,
    settings,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateQuiz(
  quizId: string,
  ownerUid: string,
  input: {
    title?: string;
    settings?: QuizSettings;
    expectedRevision: number;
  },
): Promise<{ revision: number }> {
  const data = await requireOwnedQuiz(quizId, ownerUid);
  if (data.revision !== input.expectedRevision) {
    throw new AppError(
      "CONFLICT",
      "Quiz was updated elsewhere. Refresh and try again.",
    );
  }
  if (data.status === "archived") {
    throw new AppError("QUIZ_CLOSED", "Archived quizzes cannot be edited");
  }

  const nextRevision = data.revision + 1;
  const updates: Record<string, unknown> = {
    revision: nextRevision,
    updated_at: new Date().toISOString(),
  };
  if (input.title !== undefined) updates.title = input.title;
  if (input.settings !== undefined) {
    updates.settings = quizSettingsSchema.parse(input.settings);
  }

  const supabase = getSupabaseAdmin();
  const { data: updated, error } = await supabase
    .from("quizzes")
    .update(updates)
    .eq("id", quizId)
    .eq("revision", input.expectedRevision)
    .select("revision")
    .maybeSingle();

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not update quiz");
  }
  if (!updated) {
    throw new AppError(
      "CONFLICT",
      "Quiz was updated elsewhere. Refresh and try again.",
    );
  }

  return { revision: updated.revision as number };
}

export async function deleteQuiz(
  quizId: string,
  ownerUid: string,
  options?: { force?: boolean },
) {
  const data = await requireOwnedQuiz(quizId, ownerUid);
  const supabase = getSupabaseAdmin();

  const { count } = await supabase
    .from("quiz_runs")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);

  if ((count ?? 0) > 0 && data.status !== "archived" && !options?.force) {
    const { error } = await supabase
      .from("quizzes")
      .update({ status: "archived", updated_at: new Date().toISOString() })
      .eq("id", quizId);
    if (error) {
      throw new AppError("SERVICE_UNAVAILABLE", "Could not archive quiz");
    }
    return { archived: true };
  }

  // ON DELETE CASCADE cleans up versions, questions, runs, students, rounds,
  // answers, join tokens, views, and public boards automatically.
  const { error } = await supabase.from("quizzes").delete().eq("id", quizId);
  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not delete quiz");
  }
  return { deleted: true };
}

export async function deleteArchivedQuizzes(
  ownerUid: string,
): Promise<{ deletedCount: number }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("quizzes")
    .delete()
    .eq("owner_uid", ownerUid)
    .eq("status", "archived")
    .select("id");

  if (error) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Could not delete archived quizzes",
    );
  }

  return { deletedCount: (data ?? []).length };
}

export async function createImportPreview(
  quizId: string,
  ownerUid: string,
  fileName: string,
  buffer: Buffer,
): Promise<{
  previewId: string;
  rows: ParsedImportQuestion[];
  errors: ImportRowError[];
  warnings: ImportWarning[];
  checksum: string;
}> {
  await requireOwnedQuiz(quizId, ownerUid);

  if (!fileName.toLowerCase().endsWith(".xlsx")) {
    return {
      previewId: "",
      rows: [],
      errors: [
        {
          row: 0,
          column: "File",
          code: "INVALID_FILE_EXTENSION",
          message: "Only .xlsx workbooks are supported.",
        },
      ],
      warnings: [],
      checksum: "",
    };
  }

  const parsed = parseQuizWorkbookBuffer(buffer);
  if (parsed.errors.length > 0) {
    return {
      previewId: "",
      rows: [],
      errors: parsed.errors,
      warnings: parsed.warnings,
      checksum: "",
    };
  }

  const previewId = nanoid(16);
  const now = Date.now();
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("quiz_import_previews").insert({
    id: previewId,
    quiz_id: quizId,
    file_name: fileName,
    checksum: parsed.checksum,
    rows: parsed.questions,
    warnings: parsed.warnings,
    created_by: ownerUid,
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + 15 * 60 * 1000).toISOString(),
  });

  if (error) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not save import preview");
  }

  return {
    previewId,
    rows: parsed.questions,
    errors: [],
    warnings: parsed.warnings,
    checksum: parsed.checksum,
  };
}

export async function commitImportPreview(
  quizId: string,
  ownerUid: string,
  input: { previewId: string; checksum: string; mode: "append" | "replace" },
): Promise<{ revision: number; totalQuestions: number }> {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  if (quizData.status === "archived") {
    throw new AppError("QUIZ_CLOSED", "Archived quizzes cannot be modified");
  }

  const supabase = getSupabaseAdmin();
  const { data: preview, error: pErr } = await supabase
    .from("quiz_import_previews")
    .select("*")
    .eq("id", input.previewId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (pErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not read import preview");
  }
  if (!preview) {
    throw new AppError("NOT_FOUND", "Import preview not found or expired");
  }
  if (new Date(preview.expires_at as string).getTime() < Date.now()) {
    throw new AppError(
      "CONFLICT",
      "Import preview expired. Please upload again.",
    );
  }
  if (preview.checksum !== input.checksum) {
    throw new AppError("VALIDATION_ERROR", "Import preview checksum mismatch");
  }

  const importedRows = (preview.rows as ParsedImportQuestion[]) ?? [];
  const { data: existingRows, error: exErr } = await supabase
    .from("quiz_draft_questions")
    .select("*")
    .eq("quiz_id", quizId)
    .order("sort_order", { ascending: true });

  if (exErr) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Could not load existing questions",
    );
  }

  let startOrder = 0;
  if (input.mode === "replace") {
    await supabase.from("quiz_draft_questions").delete().eq("quiz_id", quizId);
  } else {
    startOrder = (existingRows ?? []).length;
  }

  const toInsert = importedRows.map((row, idx) => ({
    quiz_id: quizId,
    id: row.id || nanoid(12),
    sort_order: startOrder + idx,
    external_id: row.externalId ?? null,
    prompt: row.prompt,
    options: row.options,
    correct_option_id: row.correctOptionId,
    duration_sec: row.durationSec ?? null,
    points: row.points ?? null,
    explanation: row.explanation ?? null,
  }));

  if (toInsert.length > 0) {
    const { error: insErr } = await supabase
      .from("quiz_draft_questions")
      .upsert(toInsert, { onConflict: "quiz_id,id" });
    if (insErr) {
      throw new AppError("SERVICE_UNAVAILABLE", "Could not commit questions");
    }
  }

  const { count } = await supabase
    .from("quiz_draft_questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);

  const totalQuestions = count ?? toInsert.length;
  const nextRevision = (quizData.revision ?? 0) + 1;

  await supabase
    .from("quizzes")
    .update({
      draft_question_count: totalQuestions,
      revision: nextRevision,
      updated_at: new Date().toISOString(),
    })
    .eq("id", quizId);

  await supabase.from("quiz_import_previews").delete().eq("id", input.previewId);

  return { revision: nextRevision, totalQuestions };
}

export async function saveDraftQuestions(
  quizId: string,
  ownerUid: string,
  input: { questions: QuestionInput[]; expectedRevision: number },
): Promise<{ revision: number; questionCount: number }> {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  if (quizData.revision !== input.expectedRevision) {
    throw new AppError(
      "CONFLICT",
      "Quiz changed elsewhere. Refresh before saving.",
    );
  }
  if (quizData.status === "archived") {
    throw new AppError("QUIZ_CLOSED", "Archived quizzes cannot be modified");
  }

  const validated = input.questions.map((q) => questionInputSchema.parse(q));
  const supabase = getSupabaseAdmin();

  const { error: delErr } = await supabase
    .from("quiz_draft_questions")
    .delete()
    .eq("quiz_id", quizId);
  if (delErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not update questions");
  }

  const toInsert = validated.map((q, idx) => ({
    quiz_id: quizId,
    id: q.id || nanoid(12),
    sort_order: idx,
    external_id: q.id ?? null,
    prompt: q.prompt,
    options: q.options,
    correct_option_id: q.correctOptionId,
    duration_sec: q.durationSec ?? null,
    points: q.points ?? null,
    explanation: q.explanation ?? null,
  }));

  if (toInsert.length > 0) {
    const { error: insErr } = await supabase
      .from("quiz_draft_questions")
      .insert(toInsert);
    if (insErr) {
      throw new AppError("SERVICE_UNAVAILABLE", "Could not save questions");
    }
  }

  const nextRevision = quizData.revision + 1;
  const { error: updErr } = await supabase
    .from("quizzes")
    .update({
      draft_question_count: validated.length,
      revision: nextRevision,
      updated_at: new Date().toISOString(),
    })
    .eq("id", quizId);
  if (updErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not update quiz metadata");
  }

  return { revision: nextRevision, questionCount: validated.length };
}

export async function publishQuizVersion(
  quizId: string,
  ownerUid: string,
  expectedRevision: number,
): Promise<{ versionId: string; revision: number; questionCount: number }> {
  const quizData = await requireOwnedQuiz(quizId, ownerUid);
  if (quizData.revision !== expectedRevision) {
    throw new AppError(
      "CONFLICT",
      "Quiz was modified elsewhere. Refresh and publish again.",
    );
  }
  if (quizData.status === "archived") {
    throw new AppError("QUIZ_CLOSED", "Archived quizzes cannot be published");
  }

  const supabase = getSupabaseAdmin();
  const { data: draftRows, error: dErr } = await supabase
    .from("quiz_draft_questions")
    .select("*")
    .eq("quiz_id", quizId)
    .order("sort_order", { ascending: true });

  if (dErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not load draft questions");
  }
  if (!draftRows || draftRows.length === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Add or import at least 1 question before publishing.",
    );
  }

  const settings = quizSettingsSchema.parse(quizData.settings ?? {});
  const versionId = nanoid(16);
  const now = new Date().toISOString();

  const snapshotQuestions = draftRows.map((d, idx) => ({
    version_id: versionId,
    id: d.id as string,
    quiz_id: quizId,
    sort_order: idx,
    prompt: d.prompt as string,
    options: d.options as QuestionInput["options"],
    correct_option_id: d.correct_option_id as QuestionInput["correctOptionId"],
    duration_sec: (d.duration_sec as number | null) ?? settings.defaultDurationSec,
    points: (d.points as number | null) ?? settings.defaultPoints,
    explanation: (d.explanation as string | null) ?? null,
  }));

  const orderedQuestionIds = snapshotQuestions.map((q) => q.id);
  const contentHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(snapshotQuestions))
    .digest("hex");

  const { error: vErr } = await supabase.from("quiz_versions").insert({
    id: versionId,
    quiz_id: quizId,
    question_count: snapshotQuestions.length,
    ordered_question_ids: orderedQuestionIds,
    content_hash: contentHash,
    created_by: ownerUid,
    published_at: now,
  });
  if (vErr) {
    throw new AppError("SERVICE_UNAVAILABLE", "Could not publish version");
  }

  const { error: qErr } = await supabase
    .from("quiz_version_questions")
    .insert(snapshotQuestions);
  if (qErr) {
    await supabase.from("quiz_versions").delete().eq("id", versionId);
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Could not snapshot version questions",
    );
  }

  const nextRevision = quizData.revision + 1;
  const { error: uErr } = await supabase
    .from("quizzes")
    .update({
      status: "published",
      current_version_id: versionId,
      revision: nextRevision,
      updated_at: now,
    })
    .eq("id", quizId)
    .eq("revision", expectedRevision);

  if (uErr) {
    await supabase.from("quiz_versions").delete().eq("id", versionId);
    throw new AppError(
      "CONFLICT",
      "Quiz was modified elsewhere. Refresh and publish again.",
    );
  }

  return {
    versionId,
    revision: nextRevision,
    questionCount: snapshotQuestions.length,
  };
}
