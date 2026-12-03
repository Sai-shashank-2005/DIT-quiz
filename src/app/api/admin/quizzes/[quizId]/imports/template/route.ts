import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/quiz/server/auth";
import { handleApiError } from "@/lib/quiz/server/http";
import { requireOwnedQuiz } from "@/lib/quiz/server/quizzes";
import { buildQuestionsTemplateXlsx } from "@/lib/quiz/xlsx-parser";

export async function GET(
  _request: Request,
  context: { params: Promise<{ quizId: string }> },
) {
  try {
    const session = await requireAdminSession();
    const { quizId } = await context.params;
    await requireOwnedQuiz(quizId, session.uid);

    const buffer = buildQuestionsTemplateXlsx();
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="quiz-questions-template.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
