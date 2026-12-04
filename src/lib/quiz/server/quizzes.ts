import "server-only";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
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

const BATCH_LIMIT = 400;

async function commitInBatches(
  ops: Array<(batch: FirebaseFirestore.WriteBatch) => void>,
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = adminDb.batch();
    const slice = ops.slice(i, i + BATCH_LIMIT);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

export function serializeTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === "string") return val;
  return new Date(0).toISOString();
}

export async function requireOwnedQuiz(
  quizId: string,
  ownerUid: string,
): Promise<{
  ref: FirebaseFirestore.DocumentReference;
  data: FirebaseFirestore.DocumentData;
}> {
  const ref = adminDb.collection("quizzes").doc(quizId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new AppError("NOT_FOUND", "Quiz not found");
  }
  const data = snap.data()!;
  if (data.ownerUid !== ownerUid) {
    throw new AppError("FORBIDDEN", "You do not have access to this quiz");
  }
  return { ref, data };
}

export async function listAdminQuizzes(ownerUid: string): Promise<QuizRecord[]> {
  // Query only by ownerUid and sort in memory so fresh Firestore databases
  // do not fail with FAILED_PRECONDITION before composite indexes finish building.
  const snap = await adminDb
    .collection("quizzes")
    .where("ownerUid", "==", ownerUid)
    .get();

  return snap.docs
    .map((doc) => {
      const d = doc.data();
      const createdAt = serializeTimestamp(d.createdAt);
      const createdAtMs =
        d.createdAt instanceof Timestamp
          ? d.createdAt.toMillis()
          : Date.parse(createdAt) || 0;
      return {
        createdAtMs,
        record: {
          id: doc.id,
          title: d.title as string,
          ownerUid: d.ownerUid as string,
          status: d.status as QuizStatus,
          revision: (d.revision as number) ?? 0,
          currentVersionId: (d.currentVersionId as string | null) ?? null,
          draftQuestionCount: (d.draftQuestionCount as number) ?? 0,
          settings: quizSettingsSchema.parse(d.settings ?? {}),
          createdAt,
          updatedAt: serializeTimestamp(d.updatedAt),
        },
      };
    })
    .sort((a, b) => {
      if (b.createdAtMs !== a.createdAtMs) {
        return b.createdAtMs - a.createdAtMs;
      }
      return b.record.id.localeCompare(a.record.id);
    })
    .map((item) => item.record);
}

export async function getAdminQuizDetail(quizId: string, ownerUid: string) {
  const { ref, data } = await requireOwnedQuiz(quizId, ownerUid);

  const [draftSnap, versionsSnap, runsSnap] = await Promise.all([
    ref.collection("draftQuestions").orderBy("order", "asc").get(),
    ref.collection("versions").orderBy("publishedAt", "desc").get(),
    ref.collection("runs").orderBy("createdAt", "desc").get(),
  ]);

  const quiz: QuizRecord = {
    id: ref.id,
    title: data.title as string,
    ownerUid: data.ownerUid as string,
    status: data.status as QuizStatus,
    revision: (data.revision as number) ?? 0,
    currentVersionId: (data.currentVersionId as string | null) ?? null,
    draftQuestionCount: draftSnap.size,
    settings: quizSettingsSchema.parse(data.settings ?? {}),
    createdAt: serializeTimestamp(data.createdAt),
    updatedAt: serializeTimestamp(data.updatedAt),
  };

  const draftQuestions: DraftQuestionRecord[] = draftSnap.docs.map((d) => {
    const q = d.data();
    return {
      id: d.id,
      order: q.order as number,
      externalId: (q.externalId as string | null) ?? null,
      prompt: q.prompt as string,
      options: q.options as QuestionInput["options"],
      correctOptionId: q.correctOptionId as QuestionInput["correctOptionId"],
      durationSec: (q.durationSec as number | null) ?? null,
      points: (q.points as number | null) ?? null,
      explanation: (q.explanation as string | null) ?? null,
    };
  });

  const versions: PublishedVersionSummary[] = versionsSnap.docs.map((v) => {
    const vd = v.data();
    return {
      id: v.id,
      questionCount: vd.questionCount as number,
      contentHash: vd.contentHash as string,
      publishedAt: serializeTimestamp(vd.publishedAt),
      createdBy: vd.createdBy as string,
    };
  });

  const runs = runsSnap.docs.map((r) => {
    const rd = r.data();
    return {
      id: r.id,
      versionId: rd.versionId as string,
      state: rd.state as string,
      revision: (rd.revision as number) ?? 0,
      questionIndex: (rd.questionIndex as number) ?? -1,
      leaderboardMode: (rd.leaderboardMode as string) ?? "hidden",
      createdAt: serializeTimestamp(rd.createdAt),
      startedAt: rd.startedAt ? serializeTimestamp(rd.startedAt) : null,
      endedAt: rd.endedAt ? serializeTimestamp(rd.endedAt) : null,
    };
  });

  return { quiz, draftQuestions, versions, runs };
}

export async function createQuiz(
  ownerUid: string,
  input: { title: string; settings?: Partial<QuizSettings> },
): Promise<{ quizId: string }> {
  const settings = quizSettingsSchema.parse(input.settings ?? {});
  const now = Timestamp.now();
  const ref = adminDb.collection("quizzes").doc();

  await ref.set({
    title: input.title,
    ownerUid,
    status: "draft",
    revision: 0,
    currentVersionId: null,
    draftQuestionCount: 0,
    settings,
    createdAt: now,
    updatedAt: now,
  });

  return { quizId: ref.id };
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
  const ref = adminDb.collection("quizzes").doc(quizId);

  const nextRevision = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Quiz not found");
    }
    const data = snap.data()!;
    if (data.ownerUid !== ownerUid) {
      throw new AppError("FORBIDDEN", "You do not have access to this quiz");
    }
    if ((data.revision ?? 0) !== input.expectedRevision) {
      throw new AppError(
        "CONFLICT",
        "Quiz was updated elsewhere. Refresh and try again.",
      );
    }
    if (data.status === "archived") {
      throw new AppError("QUIZ_CLOSED", "Archived quizzes cannot be edited");
    }

    const rev = (data.revision ?? 0) + 1;
    const updates: Record<string, unknown> = {
      revision: rev,
      updatedAt: Timestamp.now(),
    };
    if (input.title !== undefined) {
      updates.title = input.title;
    }
    if (input.settings !== undefined) {
      updates.settings = quizSettingsSchema.parse(input.settings);
    }
    tx.update(ref, updates);
    return rev;
  });

  return { revision: nextRevision };
}

async function permanentlyDeleteQuizData(
  quizRef: FirebaseFirestore.DocumentReference,
  quizId: string,
): Promise<void> {
  const [runsSnap, tokensSnap] = await Promise.all([
    quizRef.collection("runs").get(),
    adminDb.collection("quizJoinTokens").where("quizId", "==", quizId).get(),
  ]);

  await Promise.all([
    ...runsSnap.docs.flatMap((runDoc) => [
      adminDb.recursiveDelete(adminDb.collection("quizViews").doc(runDoc.id)),
      adminDb
        .collection("quizPublicBoards")
        .doc(runDoc.id)
        .delete()
        .catch(() => {}),
    ]),
    ...tokensSnap.docs.map((tokenDoc) => tokenDoc.ref.delete()),
  ]);

  await adminDb.recursiveDelete(quizRef);
}

export async function deleteQuiz(
  quizId: string,
  ownerUid: string,
  options?: { force?: boolean },
) {
  const { ref, data } = await requireOwnedQuiz(quizId, ownerUid);
  const runsSnap = await ref.collection("runs").limit(1).get();
  if (!runsSnap.empty && data.status !== "archived" && !options?.force) {
    await ref.update({ status: "archived", updatedAt: Timestamp.now() });
    return { archived: true };
  }
  await permanentlyDeleteQuizData(ref, quizId);
  return { deleted: true };
}

export async function deleteArchivedQuizzes(
  ownerUid: string,
): Promise<{ deletedCount: number }> {
  const snap = await adminDb
    .collection("quizzes")
    .where("ownerUid", "==", ownerUid)
    .get();

  const archivedDocs = snap.docs.filter((d) => d.data().status === "archived");
  for (const doc of archivedDocs) {
    await permanentlyDeleteQuizData(doc.ref, doc.id);
  }

  return { deletedCount: archivedDocs.length };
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
  const { ref } = await requireOwnedQuiz(quizId, ownerUid);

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

  const previewRef = ref.collection("importPreviews").doc();
  const now = Timestamp.now();
  const expiresAt = Timestamp.fromMillis(now.toMillis() + 30 * 60 * 1000);

  await previewRef.set({
    ownerUid,
    checksum: parsed.checksum,
    questions: parsed.questions,
    warnings: parsed.warnings,
    createdAt: now,
    expiresAt,
    committedAt: null,
  });

  return {
    previewId: previewRef.id,
    rows: parsed.questions,
    errors: [],
    warnings: parsed.warnings,
    checksum: parsed.checksum,
  };
}

export async function commitImportPreview(
  quizId: string,
  ownerUid: string,
  input: {
    previewId: string;
    checksum: string;
    mode: "append" | "replace";
  },
): Promise<{ draftVersionId: string; count: number; revision: number }> {
  const { ref } = await requireOwnedQuiz(quizId, ownerUid);
  const previewRef = ref.collection("importPreviews").doc(input.previewId);
  const previewSnap = await previewRef.get();

  if (!previewSnap.exists) {
    throw new AppError("NOT_FOUND", "Import preview not found");
  }
  const preview = previewSnap.data()!;
  if (preview.ownerUid !== ownerUid) {
    throw new AppError("FORBIDDEN", "Import preview access denied");
  }
  if (preview.committedAt) {
    throw new AppError("CONFLICT", "Import preview has already been committed");
  }
  const expiresAt = preview.expiresAt as Timestamp;
  if (expiresAt.toMillis() < Date.now()) {
    throw new AppError(
      "CONFLICT",
      "Import preview expired. Please re-upload the workbook.",
    );
  }
  if (preview.checksum !== input.checksum) {
    throw new AppError("CONFLICT", "Import preview checksum mismatch");
  }

  const imported = (preview.questions as ParsedImportQuestion[]) ?? [];
  if (imported.length === 0) {
    throw new AppError("VALIDATION_ERROR", "No questions in import preview");
  }

  const existingDraftSnap = await ref
    .collection("draftQuestions")
    .orderBy("order", "asc")
    .get();

  if (
    input.mode === "append" &&
    existingDraftSnap.size + imported.length > 500
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Combined draft questions cannot exceed 500",
    );
  }

  const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];
  let startOrder = 0;

  if (input.mode === "replace") {
    for (const doc of existingDraftSnap.docs) {
      ops.push((batch) => batch.delete(doc.ref));
    }
  } else {
    startOrder = existingDraftSnap.size;
  }

  for (let i = 0; i < imported.length; i++) {
    const q = imported[i];
    const docRef = ref.collection("draftQuestions").doc();
    ops.push((batch) =>
      batch.set(docRef, {
        order: startOrder + i,
        externalId: q.externalId ?? null,
        prompt: q.prompt,
        options: q.options,
        correctOptionId: q.correctOptionId,
        durationSec: q.durationSec ?? null,
        points: q.points ?? null,
        explanation: q.explanation ?? null,
      }),
    );
  }

  await commitInBatches(ops);

  const totalCount =
    input.mode === "replace"
      ? imported.length
      : existingDraftSnap.size + imported.length;

  const nextRevision = await adminDb.runTransaction(async (tx) => {
    const quizSnap = await tx.get(ref);
    const rev = ((quizSnap.data()?.revision as number) ?? 0) + 1;
    tx.update(previewRef, { committedAt: Timestamp.now() });
    tx.update(ref, {
      draftQuestionCount: totalCount,
      revision: rev,
      updatedAt: Timestamp.now(),
    });
    return rev;
  });

  return {
    draftVersionId: `draft-${nextRevision}`,
    count: totalCount,
    revision: nextRevision,
  };
}

export async function saveDraftQuestions(
  quizId: string,
  ownerUid: string,
  input: { questions: QuestionInput[]; expectedRevision: number },
): Promise<{ revision: number; count: number }> {
  const { ref, data } = await requireOwnedQuiz(quizId, ownerUid);
  if ((data.revision ?? 0) !== input.expectedRevision) {
    throw new AppError(
      "CONFLICT",
      "Quiz was updated elsewhere. Refresh and try again.",
    );
  }

  const validated = input.questions.map((q) => questionInputSchema.parse(q));
  const existingSnap = await ref.collection("draftQuestions").get();

  const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];
  for (const doc of existingSnap.docs) {
    ops.push((batch) => batch.delete(doc.ref));
  }
  for (let i = 0; i < validated.length; i++) {
    const q = validated[i];
    const docRef = q.id
      ? ref.collection("draftQuestions").doc(q.id)
      : ref.collection("draftQuestions").doc();
    ops.push((batch) =>
      batch.set(docRef, {
        order: i,
        externalId: q.id ?? null,
        prompt: q.prompt,
        options: q.options,
        correctOptionId: q.correctOptionId,
        durationSec: q.durationSec ?? null,
        points: q.points ?? null,
        explanation: q.explanation ?? null,
      }),
    );
  }

  await commitInBatches(ops);

  const nextRevision = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const currRev = (snap.data()?.revision as number) ?? 0;
    if (currRev !== input.expectedRevision) {
      throw new AppError(
        "CONFLICT",
        "Quiz was updated concurrently. Refresh and retry.",
      );
    }
    const rev = currRev + 1;
    tx.update(ref, {
      draftQuestionCount: validated.length,
      revision: rev,
      updatedAt: Timestamp.now(),
    });
    return rev;
  });

  return { revision: nextRevision, count: validated.length };
}

export async function publishQuizVersion(
  quizId: string,
  ownerUid: string,
  expectedRevision: number,
): Promise<{ versionId: string; revision: number; questionCount: number }> {
  const { ref, data } = await requireOwnedQuiz(quizId, ownerUid);
  if ((data.revision ?? 0) !== expectedRevision) {
    throw new AppError(
      "CONFLICT",
      "Quiz was modified. Refresh before publishing.",
    );
  }

  const settings = quizSettingsSchema.parse(data.settings ?? {});
  const draftSnap = await ref
    .collection("draftQuestions")
    .orderBy("order", "asc")
    .get();

  if (draftSnap.empty) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Add at least one question before publishing.",
    );
  }

  const versionRef = ref.collection("versions").doc();
  const orderedQuestionIds: string[] = [];
  const canonicalPayload: unknown[] = [];
  const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

  for (let i = 0; i < draftSnap.docs.length; i++) {
    const q = draftSnap.docs[i].data();
    const qRef = versionRef.collection("questions").doc();
    const resolvedDuration =
      typeof q.durationSec === "number"
        ? q.durationSec
        : settings.defaultDurationSec;
    const resolvedPoints =
      typeof q.points === "number" ? q.points : settings.defaultPoints;

    const record = {
      order: i,
      prompt: q.prompt as string,
      options: q.options as QuestionInput["options"],
      correctOptionId: q.correctOptionId as QuestionInput["correctOptionId"],
      durationSec: resolvedDuration,
      points: resolvedPoints,
      explanation: (q.explanation as string | null) ?? null,
    };

    orderedQuestionIds.push(qRef.id);
    canonicalPayload.push(record);
    ops.push((batch) => batch.set(qRef, record));
  }

  const contentHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(canonicalPayload))
    .digest("hex");

  const now = Timestamp.now();

  try {
    await commitInBatches(ops);
    await versionRef.set({
      questionCount: orderedQuestionIds.length,
      orderedQuestionIds,
      contentHash,
      publishedAt: now,
      createdBy: ownerUid,
    });
  } catch {
    // Clean up failed staging documents without touching currentVersionId
    await adminDb.recursiveDelete(versionRef).catch(() => {});
    throw new AppError("SERVICE_UNAVAILABLE", "Failed to publish quiz version");
  }

  const nextRevision = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const currRev = (snap.data()?.revision as number) ?? 0;
    if (currRev !== expectedRevision) {
      throw new AppError(
        "CONFLICT",
        "Quiz changed during publish. Please retry.",
      );
    }
    const rev = currRev + 1;
    tx.update(ref, {
      status: "published",
      currentVersionId: versionRef.id,
      revision: rev,
      updatedAt: Timestamp.now(),
    });
    return rev;
  });

  return {
    versionId: versionRef.id,
    revision: nextRevision,
    questionCount: orderedQuestionIds.length,
  };
}
