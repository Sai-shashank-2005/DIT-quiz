import { LiveQuizLeaderboard } from "@/components/leaderboard/leaderboard-views";

export const dynamic = "force-dynamic";

export default async function QuizLeaderboardPage({
  params,
}: {
  params: Promise<{ id: string; runId: string }>;
}) {
  const { runId } = await params;
  return <LiveQuizLeaderboard runId={runId} />;
}
