"use client";

import { motion } from "framer-motion";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { CountUp } from "@/components/reactbits/count-up";
import { AppHeader } from "@/components/app-header";
import { cn } from "@/lib/utils";

interface Stats {
  grandTotal: number;
  judgeCount: number;
  stages: Record<string, {
    finalScore: number;
    cumulativeScore: number;
    judgeCount: number;
  }>;
  feedbacks: { judgeName: string; stageId: string; text: string }[];
}

interface JudgeScore {
  judgeName: string;
  stageId: string;
  criteriaScores: Record<string, number>;
  total: number;
  feedback: string;
}

interface Props {
  eventName: string;
  eventDate: string;
  participantName: string;
  projectTitle: string;
  stages: any[];
  judgeScores?: JudgeScore[];
  stats: Stats | null;
}

export function ScoreCardView({
  eventName,
  eventDate,
  participantName,
  projectTitle,
  stages = [],
  judgeScores = [],
  stats,
}: Props) {
  if (!stats) {
    return (
      <div className="min-h-dvh bg-background flex flex-col">
        <AppHeader title={participantName} backLabel="Back" />
        <div className="flex-1 flex items-center justify-center p-6">
          <BlurFade>
            <div className="text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto">
                <svg className="w-7 h-7 text-muted-foreground" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-lg font-medium">No scores yet</p>
              <p className="text-sm text-muted-foreground max-w-[240px] mx-auto">
                Scores for {participantName} will appear here once judges submit their evaluations.
              </p>
            </div>
          </BlurFade>
        </div>
      </div>
    );
  }

  const enabledStages = stages.filter(s => s.enabled);
  const maxGrandTotal = enabledStages.reduce((acc, stage) => {
    return acc + stage.criteria.reduce((cAcc: number, c: any) => cAcc + (c.maxPoints || 0), 0);
  }, 0) || 100;

  return (
    <div className="min-h-dvh bg-background relative overflow-hidden flex flex-col">
      <AppHeader title={participantName} subtitle={eventName} backLabel="Back" />

      <div className="absolute top-0 inset-x-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.06),transparent_70%)]" />

      <div className="flex-1 p-6 max-w-md mx-auto relative z-10 w-full">
        <BlurFade delay={0.1}>
          <div className="text-center mb-6">
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-medium">{eventName}</p>
            <h1 className="text-2xl font-bold mt-2 tracking-tight text-balance">{participantName}</h1>
            <p className="text-sm text-muted-foreground mt-1">{projectTitle}</p>
          </div>
        </BlurFade>

        {/* Total Score */}
        <BlurFade delay={0.2}>
          <div className="text-center py-6 bg-muted/30 rounded-2xl mb-8 border">
            <div className="inline-flex items-baseline gap-0.5">
              <span className="text-5xl font-bold tabular-nums text-primary">
                <CountUp value={stats.grandTotal} duration={1.5} />
              </span>
              <span className="text-lg text-muted-foreground font-medium">/{maxGrandTotal}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Grand Total (Average of all judges per stage)
            </p>
          </div>
        </BlurFade>

        {/* Stage Scores Breakdown */}
        <BlurFade delay={0.3}>
          <div className="space-y-3 mb-8">
            <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Stage Breakdown</h2>
            {enabledStages.map((stage, i) => {
              const stageStat = stats.stages[stage.id];
              const maxStagePoints = stage.criteria.reduce((acc: number, c: any) => acc + (c.maxPoints || 0), 0);
              
              return (
                <motion.div
                  key={stage.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 + i * 0.1 }}
                  className="bg-muted/50 rounded-xl p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold">{stage.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {stageStat ? `${stageStat.judgeCount} judge(s)` : "No scores"}
                    </div>
                  </div>
                  <div className="text-xl font-bold tabular-nums">
                    {stageStat ? stageStat.finalScore : 0}
                    <span className="text-xs text-muted-foreground font-normal ml-1">/{maxStagePoints}</span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </BlurFade>

        {/* Feedback Quotes */}
        {stats.feedbacks.length > 0 && (
          <BlurFade delay={0.5}>
            <div className="space-y-4 mb-8">
              <h2 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Judge Feedback</h2>
              {stats.feedbacks.map((f, i) => {
                const stageName = stages.find(s => s.id === f.stageId)?.name || "Unknown Stage";
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.6 + i * 0.1 }}
                    className="space-y-1"
                  >
                    <blockquote className="border-l-2 border-primary/30 pl-3 text-sm text-foreground/80 italic leading-relaxed">
                      &ldquo;{f.text}&rdquo;
                    </blockquote>
                    <p className="text-[11px] text-muted-foreground text-right font-medium">
                      — {f.judgeName} ({stageName})
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </BlurFade>
        )}

        {/* Share button */}
        <BlurFade delay={0.8}>
          <div className="flex justify-center mt-6">
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                if (typeof navigator !== "undefined" && navigator.share) {
                  navigator.share({
                    title: `${participantName} - ${eventName}`,
                    text: `${participantName} scored ${stats.grandTotal.toFixed(1)}/${maxGrandTotal} at ${eventName}!`,
                    url: window.location.href,
                  });
                } else {
                  navigator.clipboard.writeText(window.location.href);
                  alert("Link copied to clipboard!");
                }
              }}
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/70 px-5 py-2.5 rounded-full transition-colors cursor-pointer"
            >
              Share Score Card
            </motion.button>
          </div>
        </BlurFade>

        {/* Footer */}
        <p className="text-[10px] text-center text-muted-foreground mt-8 pb-6">
          {eventName} · {eventDate}
        </p>
      </div>
    </div>
  );
}
