import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { getAdminSession } from "@/lib/quiz/server/auth";
import { getRunRoster } from "@/lib/quiz/server/lobby";
import { getHostRunDetails } from "@/lib/quiz/server/runs";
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

  let hostDetails;
  let roster;
  try {
    [hostDetails, roster] = await Promise.all([
      getHostRunDetails(id, runId, session.uid),
      getRunRoster(id, runId, session.uid),
    ]);
  } catch {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title="Host Run Control"
        subtitle={hostDetails.quizTitle}
        backLabel="Quiz"
        backHref={`/admin/quiz/${id}`}
      />

      <div className="flex-1 p-5 max-w-6xl mx-auto w-full">
        <HostRunConsole
          quizId={id}
          runId={runId}
          initialRun={hostDetails.run}
          initialQuestion={hostDetails.activeQuestion}
          initialSubmissionCount={hostDetails.submissionCount}
          initialStudents={roster.students}
          initialTeamCounts={roster.teamCounts}
        />
      </div>
    </div>
  );
}
