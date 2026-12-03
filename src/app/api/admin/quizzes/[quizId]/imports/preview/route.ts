import { requireAdminSession, requireOriginCheck } from "@/lib/quiz/server/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/quiz/server/http";
import { createImportPreview } from "@/lib/quiz/server/quizzes";
import { MAX_XLSX_COMPRESSED_BYTES } from "@/lib/quiz/xlsx-parser";

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    requireOriginCheck(request);
    const session = await requireAdminSession();
    const { quizId } = await context.params;

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("VALIDATION_ERROR", "Missing .xlsx workbook file");
    }
    if (file.size > MAX_XLSX_COMPRESSED_BYTES) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Workbook exceeds the 5 MiB limit",
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await createImportPreview(
      quizId,
      session.uid,
      file.name,
      buffer,
    );

    if (result.errors.length > 0) {
      return jsonOk(
        {
          ok: false,
          previewId: "",
          rows: [],
          errors: result.errors,
          warnings: result.warnings,
          checksum: "",
        },
        400,
      );
    }

    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
