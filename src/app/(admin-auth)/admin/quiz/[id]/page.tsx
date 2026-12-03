import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { getAdminSession } from "@/lib/quiz/server/auth";
import { getAdminQuizDetail } from "@/lib/quiz/server/quizzes";
import { QuizWorkspace } from "./quiz-workspace";

export const dynamic = "force-dynamic";

export default async function AdminQuizPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const { id } = await params;

  let detail;
  try {
    detail = await getAdminQuizDetail(id, session.uid);
  } catch {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title={detail.quiz.title}
        subtitle={`Quiz Manager · ${detail.quiz.status.toUpperCase()}`}
        backLabel="Dashboard"
        backHref="/admin/dashboard"
      />

      <div className="flex-1 p-5 max-w-6xl mx-auto w-full">
        <QuizWorkspace
          initialQuiz={detail.quiz}
          initialQuestions={detail.draftQuestions}
          initialVersions={detail.versions}
          initialRuns={detail.runs}
        />
      </div>
    </div>
  );
}
