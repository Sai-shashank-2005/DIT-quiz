import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { getAdminSession } from "@/lib/quiz/server/auth";
import { getHostRunSnapshot } from "@/lib/quiz/server/runs";
import { HostRunConsole } from "./host-run-console";

export const dynamic = "force-dynamic";

export default async function HostRunPage({
  params,
}: {
  params: Promise<{ id: string; runId: string }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const { id, runId } = await params;

  let snapshot;
  try {
    snapshot = await getHostRunSnapshot(id, runId, session.uid);
  } catch {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title="Host Run Control"
        subtitle={snapshot.quizTitle}
        backLabel="Quiz"
        backHref={`/admin/quiz/${id}`}
      />

      <div className="flex-1 p-5 max-w-6xl mx-auto w-full">
        <HostRunConsole
          quizId={id}
          runId={runId}
          initialRun={snapshot.run}
          initialQuestion={snapshot.activeQuestion}
          initialSubmissionCount={snapshot.submissionCount}
          initialStudents={snapshot.students}
          initialTeamCounts={snapshot.teamCounts}
        />
      </div>
    </div>
  );
}
