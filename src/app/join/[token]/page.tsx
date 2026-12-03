import Link from "next/link";
import { getJoinMetadataByToken } from "@/lib/quiz/server/lobby";
import { StudentJoinForm } from "@/components/quiz/student-join-form";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function JoinQuizPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const meta = await getJoinMetadataByToken(token);

  if (!meta.valid || !meta.quizTitle || !meta.teamNames) {
    return (
      <div className="min-h-dvh bg-background flex items-center justify-center p-6">
        <div className="max-w-sm w-full text-center space-y-4">
          <h1 className="text-xl font-bold">Cannot Join Quiz</h1>
          <p className="text-sm text-muted-foreground">
            {meta.reason || "This QR join link is invalid or expired."}
          </p>
          <Link href="/">
            <Button variant="outline" className="cursor-pointer">
              Back to Home
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <StudentJoinForm
      token={token}
      quizTitle={meta.quizTitle}
      teamNames={meta.teamNames}
      defaultDurationSec={meta.defaultDurationSec ?? 30}
      defaultPoints={meta.defaultPoints ?? 100}
      rankingMode={meta.rankingMode ?? "average"}
      pacingMode={meta.pacingMode ?? "self_paced"}
      scoringMode={meta.scoringMode ?? "time_weighted"}
    />
  );
}
