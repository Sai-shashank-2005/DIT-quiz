import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getAdminSession } from "@/lib/quiz/server/auth";
import { requireOwnedQuiz } from "@/lib/quiz/server/quizzes";
import {
  getOriginFromHeaders,
  normalizeJoinUrl,
} from "@/lib/quiz/server/tokens";
import { QuizQRSheet } from "./qr-sheet";

export const dynamic = "force-dynamic";

export default async function QuizQRPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ runId?: string }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const { id } = await params;
  const { runId: requestedRunId } = await searchParams;

  let quizTitle = "";
  let runId = requestedRunId || "";
  let joinUrl = "";
  let runState = "lobby";

  try {
    const quizData = await requireOwnedQuiz(id, session.uid);
    quizTitle = quizData.title;
    const supabase = getSupabaseAdmin();

    if (runId) {
      const { data: rd } = await supabase
        .from("quiz_runs")
        .select("admin_join_url, state")
        .eq("id", runId)
        .eq("quiz_id", id)
        .maybeSingle();
      if (!rd) notFound();
      joinUrl = (rd.admin_join_url as string) || "";
      runState = rd.state as string;
    } else {
      const { data: latestRuns } = await supabase
        .from("quiz_runs")
        .select("id, admin_join_url, state")
        .eq("quiz_id", id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (!latestRuns || latestRuns.length === 0) {
        redirect(`/admin/quiz/${id}`);
      }
      const doc = latestRuns[0];
      runId = doc.id as string;
      joinUrl = (doc.admin_join_url as string) || "";
      runState = doc.state as string;
    }
  } catch {
    notFound();
  }

  const requestOrigin = getOriginFromHeaders(await headers());
  joinUrl = normalizeJoinUrl(joinUrl, requestOrigin);

  return (
    <QuizQRSheet
      quizId={id}
      runId={runId}
      quizTitle={quizTitle}
      initialJoinUrl={joinUrl}
      runState={runState}
    />
  );
}
