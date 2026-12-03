import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/quiz/server/auth";
import { exportQuizRunXlsx } from "@/lib/quiz/server/export";
import { handleApiError } from "@/lib/quiz/server/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ quizId: string; runId: string }> },
) {
  try {
    const session = await requireAdminSession();
    const { quizId, runId } = await context.params;
    const buffer = await exportQuizRunXlsx(quizId, runId, session.uid);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Quiz_Results_${runId.slice(0, 8)}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
