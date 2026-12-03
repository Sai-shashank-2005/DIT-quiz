import { QuizPlayShell } from "./quiz-play-shell";

export const dynamic = "force-dynamic";

export default async function PlayQuizPage({
  params,
}: {
  params: Promise<{ quizId: string; runId: string }>;
}) {
  const { quizId, runId } = await params;
  return <QuizPlayShell quizId={quizId} runId={runId} />;
}
