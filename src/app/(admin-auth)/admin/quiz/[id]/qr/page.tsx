import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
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
    const { ref, data } = await requireOwnedQuiz(id, session.uid);
    quizTitle = data.title as string;

    if (runId) {
      const runSnap = await ref.collection("runs").doc(runId).get();
      if (!runSnap.exists) notFound();
      const rd = runSnap.data()!;
      joinUrl = (rd.adminJoinUrl as string) || "";
      runState = rd.state as string;
    } else {
      const latestRuns = await ref
        .collection("runs")
        .orderBy("createdAt", "desc")
        .limit(1)
        .get();
      if (latestRuns.empty) {
        redirect(`/admin/quiz/${id}`);
      }
      const doc = latestRuns.docs[0];
      runId = doc.id;
      joinUrl = (doc.data().adminJoinUrl as string) || "";
      runState = doc.data().state as string;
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
