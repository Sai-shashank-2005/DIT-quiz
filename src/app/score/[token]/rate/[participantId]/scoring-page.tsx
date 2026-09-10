"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AppHeader } from "@/components/app-header";
import { BlurFade } from "@/components/reactbits/blur-fade";
import { Magnet } from "@/components/reactbits/magnet";
import { submitScore, markNoShow } from "@/lib/actions/scores";

interface ScoringPageProps {
  eventId: string;
  eventName: string;
  token: string;
  participantId: string;
  participantName: string;
  projectTitle: string;
  grade?: string;
  type?: string;
  members?: string[];
  location?: number;
  table?: number;
  registrationNumber?: string;
  description?: string;
  summary?: string;
  stages: any[];
}

export function ScoringPage({
  eventId,
  eventName,
  token,
  participantId,
  participantName,
  projectTitle,
  grade,
  type,
  members,
  location,
  table,
  registrationNumber,
  description,
  summary,
  stages,
}: ScoringPageProps) {
  const router = useRouter();
  const enabledStages = stages.filter(s => s.enabled);
  
  const [selectedStageId, setSelectedStageId] = useState(enabledStages.length > 0 ? enabledStages[0].id : "");
  const [criteriaScores, setCriteriaScores] = useState<Record<string, number>>({});
  
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const activeStage = enabledStages.find(s => s.id === selectedStageId);
  const maxStageTotal = activeStage ? activeStage.criteria.reduce((acc: number, c: any) => acc + c.maxPoints, 0) : 0;
  
  const total = Object.values(criteriaScores).reduce((acc, score) => acc + (score || 0), 0);

  // Get judge name from localStorage
  const judgeName =
    typeof window !== "undefined"
      ? localStorage.getItem(`judge-${eventId}`) || "Judge"
      : "Judge";

  function getScoreColor() {
    if (maxStageTotal === 0) return "text-muted-foreground";
    const percent = total / maxStageTotal;
    if (percent >= 0.8) return "text-primary";
    if (percent >= 0.5) return "text-foreground";
    return "text-muted-foreground";
  }

  function handleScoreChange(criteriaId: string, value: string, maxPoints: number) {
    let num = parseInt(value, 10);
    if (isNaN(num)) num = 0;
    if (num < 0) num = 0;
    if (num > maxPoints) num = maxPoints;
    setCriteriaScores(prev => ({ ...prev, [criteriaId]: num }));
  }

  async function handleSubmit() {
    if (!selectedStageId) {
      setError("Please select a stage to score.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const result = await submitScore({
      eventId,
      participantId,
      judgeName,
      stageId: selectedStageId,
      criteriaScores,
      feedback: feedback || undefined,
    });

    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    setSuccess(true);
    setTimeout(() => {
      router.push(`/score/${token}`);
    }, 1500);
  }

  async function handleNoShow() {
    if (!selectedStageId) {
      setError("Please select a stage.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await markNoShow({ eventId, participantId, judgeName, stageId: selectedStageId });
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSuccess(true);
    setTimeout(() => {
      router.push(`/score/${token}`);
    }, 1200);
  }

  if (enabledStages.length === 0) {
    return (
      <div className="min-h-dvh bg-background flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-xl font-semibold mb-2">No Stages Enabled</h2>
        <p className="text-muted-foreground mb-6">The event administrator has not enabled any scoring stages yet.</p>
        <Button onClick={() => router.push(`/score/${token}`)}>Go Back</Button>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title="Score"
        subtitle={participantName}
        backLabel="Back"
        backHref={`/score/${token}`}
      />

      <AnimatePresence mode="wait">
        {success ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex-1 flex flex-col items-center justify-center gap-4 p-6"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.1 }}
              className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center"
            >
              <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <motion.path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.3 }} />
              </svg>
            </motion.div>
            <p className="text-lg font-medium">Score submitted!</p>
            <p className="text-sm text-muted-foreground">{total}/{maxStageTotal}</p>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 overflow-y-auto"
          >
            <div className="p-5 max-w-lg mx-auto w-full space-y-6">
              {/* Stage Selection */}
              <BlurFade delay={0.05}>
                <div className="space-y-2">
                  <Label>Scoring Stage</Label>
                  <select 
                    className="w-full p-3 rounded-xl border bg-background text-foreground"
                    value={selectedStageId}
                    onChange={(e) => {
                      setSelectedStageId(e.target.value);
                      setCriteriaScores({});
                    }}
                  >
                    {enabledStages.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </BlurFade>

              {/* Participant info */}
              <BlurFade delay={0.1}>
                <div className="bg-muted/30 rounded-xl p-4 space-y-3">
                  <div>
                    {registrationNumber && (
                      <div className="text-sm font-bold text-primary mb-1">
                        {registrationNumber}
                      </div>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-semibold">
                        {participantName} 
                      </h2>
                      {type === "team" && <span className="text-[10px] font-medium bg-primary/10 text-primary px-1.5 py-0.5 rounded">Team</span>}
                    </div>
                    {projectTitle && <p className="text-sm text-muted-foreground mt-0.5 font-medium">{projectTitle}</p>}
                  </div>

                  {description && (
                    <div className="text-xs text-foreground/80 mt-2">
                      <strong className="text-muted-foreground block mb-0.5">Description:</strong>
                      {description}
                    </div>
                  )}
                  {summary && (
                    <div className="text-xs text-foreground/80">
                      <strong className="text-muted-foreground block mb-0.5">Summary:</strong>
                      {summary}
                    </div>
                  )}
                </div>
              </BlurFade>

              {/* Dynamic Criteria */}
              {activeStage?.criteria.map((cat: any, i: number) => (
                <BlurFade key={cat.id} delay={0.15 + i * 0.05}>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm">{cat.name}</Label>
                      <span className="text-xs text-muted-foreground">Max {cat.maxPoints}</span>
                    </div>
                    <div className="flex items-center gap-4 bg-muted/20 p-3 rounded-xl border">
                      <input 
                        type="range"
                        min="0"
                        max={cat.maxPoints}
                        value={criteriaScores[cat.id] || 0}
                        onChange={(e) => handleScoreChange(cat.id, e.target.value, cat.maxPoints)}
                        className="flex-1 accent-primary"
                      />
                      <input 
                        type="number" 
                        min="0" 
                        max={cat.maxPoints} 
                        value={criteriaScores[cat.id] || 0}
                        onChange={(e) => handleScoreChange(cat.id, e.target.value, cat.maxPoints)}
                        className="w-16 p-2 rounded border text-center font-medium"
                      />
                    </div>
                  </div>
                </BlurFade>
              ))}

              {/* Feedback */}
              <BlurFade delay={0.35}>
                <div className="space-y-2">
                  <Label htmlFor="feedback">Feedback (optional)</Label>
                  <Textarea
                    id="feedback"
                    placeholder="What stood out? Any suggestions for improvement?"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    maxLength={500}
                    rows={3}
                    className="resize-none"
                  />
                </div>
              </BlurFade>

              {/* Error */}
              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="bg-destructive/10 text-destructive text-sm p-3 rounded-lg flex items-center justify-between overflow-hidden"
                  >
                    <span>{error}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Total */}
              <div className="text-center py-2">
                <motion.span
                  key={total}
                  initial={{ scale: 1.3 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 400, damping: 15 }}
                  className={`text-3xl font-bold tabular-nums inline-block ${getScoreColor()}`}
                >
                  {total}
                </motion.span>
                <span className="text-base text-muted-foreground">/{maxStageTotal}</span>
              </div>

              {/* Submit + No Show */}
              <div className="space-y-3 pb-8">
                <Magnet strength={0.08}>
                  <Button onClick={handleSubmit} disabled={submitting} className="w-full h-12 text-base cursor-pointer">
                    {submitting ? "Submitting..." : "Submit Score"}
                  </Button>
                </Magnet>
                <button type="button" onClick={handleNoShow} disabled={submitting} className="w-full h-10 text-sm font-medium text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2">
                  Student Not Present (No Show)
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
