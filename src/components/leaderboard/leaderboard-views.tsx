"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useLeaderboard } from "@/hooks/use-leaderboard";
import type { IndividualRankRow, TeamRankRow } from "@/lib/quiz/ranking";
import { AppHeader } from "@/components/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { CountUp } from "@/components/reactbits/count-up";
import { SplitText } from "@/components/reactbits/split-text";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { cn } from "@/lib/utils";

const MEDALS = ["🥇", "🥈", "🥉"];

function RankPodium({
  items,
}: {
  items: Array<{ id: string; title: string; subtitle: string; points: number; rank: number }>;
}) {
  const top3 = items.slice(0, 3);
  if (top3.length === 0) return null;

  return (
    <div className="grid sm:grid-cols-3 gap-3">
      {top3.map((item, idx) => (
        <BlurFade key={item.id} delay={0.05 + idx * 0.08}>
          <SpotlightCard className="rounded-2xl border bg-card p-5 text-center space-y-2 h-full">
            <div className="text-3xl">{MEDALS[item.rank - 1] ?? `#${item.rank}`}</div>
            <p className="font-bold text-base truncate">{item.title}</p>
            <p className="text-xs text-muted-foreground truncate">
              {item.subtitle}
            </p>
            <div className="text-2xl font-bold tabular-nums text-primary">
              <CountUp value={item.points} duration={0.8} decimals={0} />{" "}
              <span className="text-xs font-normal text-muted-foreground">
                pts
              </span>
            </div>
          </SpotlightCard>
        </BlurFade>
      ))}
    </div>
  );
}

function IndividualLeaderboard({ rows }: { rows: IndividualRankRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        No individual rankings published yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <RankPodium
        items={rows.map((r) => ({
          id: r.publicStudentId,
          title: r.displayName,
          subtitle: r.teamName,
          points: r.totalPoints,
          rank: r.rank,
        }))}
      />

      <div className="space-y-2">
        {rows.map((row) => (
          <motion.div
            key={row.publicStudentId}
            layout
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3.5 rounded-xl border bg-card flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-muted font-mono text-sm font-bold flex items-center justify-center shrink-0">
                {row.rank <= 3 ? MEDALS[row.rank - 1] : row.rank}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">
                  {row.displayName}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {row.teamName} · {row.correctCount}/{row.answeredCount} correct
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-bold font-mono tabular-nums text-base text-primary">
                {row.totalPoints}
              </p>
              <p className="text-[10px] text-muted-foreground uppercase">pts</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function TeamLeaderboard({
  rows,
  rankingMode,
}: {
  rows: TeamRankRow[];
  rankingMode: "average" | "sum";
}) {
  const rankedTeams = rows.filter((t) => t.rank !== null);

  return (
    <div className="space-y-4">
      <RankPodium
        items={rankedTeams.map((t) => ({
          id: String(t.teamNumber),
          title: t.teamName,
          subtitle: `${t.memberCount} member(s) · Total ${t.totalPoints}`,
          points:
            rankingMode === "average"
              ? Math.round(t.averagePoints)
              : t.totalPoints,
          rank: t.rank!,
        }))}
      />

      <div className="space-y-2">
        {rows.map((team) => {
          const isUnranked = team.rank === null;
          return (
            <motion.div
              key={team.teamNumber}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "p-3.5 rounded-xl border bg-card flex items-center justify-between gap-3",
                isUnranked && "opacity-60",
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-muted font-mono text-sm font-bold flex items-center justify-center shrink-0">
                  {isUnranked
                    ? "—"
                    : team.rank! <= 3
                      ? MEDALS[team.rank! - 1]
                      : team.rank}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">
                    {team.teamName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isUnranked
                      ? "No members joined (Unranked)"
                      : `${team.memberCount} member(s) · Total ${team.totalPoints} pts`}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                {isUnranked ? (
                  <Badge variant="outline" className="text-xs">
                    Unranked
                  </Badge>
                ) : (
                  <>
                    <p className="font-bold font-mono tabular-nums text-base text-primary">
                      {rankingMode === "average"
                        ? team.averagePoints
                        : team.totalPoints}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase">
                      {rankingMode === "average" ? "avg pts" : "total pts"}
                    </p>
                  </>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function LiveQuizLeaderboard({ runId }: { runId: string }) {
  const { board, loading, hidden, error } = useLeaderboard(runId);
  const [tab, setTab] = useState<"individual" | "teams" | "split">("teams");
  const [fullscreen, setFullscreen] = useState(false);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen();
      setFullscreen(true);
    } else {
      void document.exitFullscreen();
      setFullscreen(false);
    }
  }

  return (
    <div
      className={cn(
        "min-h-dvh bg-background flex flex-col",
        fullscreen && "p-6",
      )}
    >
      <div className="print:hidden">
        <AppHeader
          title="Live Quiz Leaderboard"
          subtitle={board?.title || "Rankings"}
          rightAction={
            <Button
              size="sm"
              variant="outline"
              onClick={toggleFullscreen}
              className="text-xs h-8 cursor-pointer"
            >
              {fullscreen ? "Exit Fullscreen" : "Projector"}
            </Button>
          }
        />
      </div>

      <main className="flex-1 p-5 max-w-6xl mx-auto w-full space-y-6">
        {error && (
          <div
            className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs text-center"
            role="status"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-sm text-muted-foreground">
            Loading leaderboard...
          </div>
        ) : hidden || !board ? (
          <Card className="max-w-md mx-auto mt-10">
            <CardContent className="py-12 text-center space-y-3">
              <Badge variant="secondary">Board Hidden</Badge>
              <h2 className="text-xl font-bold">Leaderboard Hidden by Host</h2>
              <p className="text-sm text-muted-foreground">
                Rankings will appear here when the host enables live or final
                visibility.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={board.mode === "final" ? "default" : "secondary"}
                    className="uppercase text-xs"
                  >
                    {board.mode === "final" ? "Final Results" : "Live"}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    Team Scoring:{" "}
                    {board.rankingMode === "average" ? "Average" : "Sum"}
                  </Badge>
                </div>
                <SplitText
                  text={board.title}
                  className="text-2xl font-bold"
                  delay={0.02}
                />
              </div>

              <div className="flex items-center gap-1.5" role="tablist">
                <Button
                  size="sm"
                  role="tab"
                  aria-selected={tab === "teams"}
                  variant={tab === "teams" ? "default" : "outline"}
                  onClick={() => setTab("teams")}
                  className="cursor-pointer"
                >
                  Teams (1–10)
                </Button>
                <Button
                  size="sm"
                  role="tab"
                  aria-selected={tab === "individual"}
                  variant={tab === "individual" ? "default" : "outline"}
                  onClick={() => setTab("individual")}
                  className="cursor-pointer"
                >
                  Individuals
                </Button>
                <Button
                  size="sm"
                  role="tab"
                  aria-selected={tab === "split"}
                  variant={tab === "split" ? "default" : "outline"}
                  onClick={() => setTab("split")}
                  className="hidden md:inline-flex cursor-pointer"
                >
                  Split Projector
                </Button>
              </div>
            </div>

            {tab === "teams" && (
              <TeamLeaderboard
                rows={board.teams}
                rankingMode={board.rankingMode}
              />
            )}

            {tab === "individual" && (
              <IndividualLeaderboard rows={board.individuals} />
            )}

            {tab === "split" && (
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="text-base font-bold">Team Rankings</h3>
                  <TeamLeaderboard
                    rows={board.teams}
                    rankingMode={board.rankingMode}
                  />
                </div>
                <div className="space-y-3">
                  <h3 className="text-base font-bold">Individual Rankings</h3>
                  <IndividualLeaderboard rows={board.individuals} />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
