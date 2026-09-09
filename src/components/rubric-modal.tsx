"use client";

import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";

interface RubricModalProps {
  eventId: string;
  onAcknowledge: () => void;
}

export function RubricModal({ eventId, onAcknowledge }: RubricModalProps) {
  function handleAcknowledge() {
    localStorage.setItem(`rubric-ack-${eventId}`, "true");
    onAcknowledge();
  }

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Header */}
      <div className="sticky top-0 bg-background/95 backdrop-blur-sm border-b px-5 py-3 z-10">
        <h1 className="text-lg font-semibold text-center">Scoring Instructions</h1>
        <p className="text-xs text-muted-foreground text-center mt-0.5">
          Please review before scoring
        </p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
        {/* Instructions */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-primary/5 border border-primary/10 rounded-xl p-4 space-y-2"
        >
          <p className="text-sm font-medium">How to score</p>
          <ul className="text-xs text-muted-foreground space-y-1.5">
            <li className="flex gap-2">
              <span className="text-primary font-bold shrink-0">1.</span>
              Select the active stage you are scoring for.
            </li>
            <li className="flex gap-2">
              <span className="text-primary font-bold shrink-0">2.</span>
              Evaluate each project on the criteria defined for that stage.
            </li>
            <li className="flex gap-2">
              <span className="text-primary font-bold shrink-0">3.</span>
              Grade each criteria up to the maximum points (score 0 if project is absent).
            </li>
            <li className="flex gap-2">
              <span className="text-primary font-bold shrink-0">4.</span>
              Submit scores independently based on your own judgement.
            </li>
          </ul>
        </motion.div>

        {/* Spacer for button */}
        <div className="h-20" />
      </div>

      {/* Fixed bottom button */}
      <div className="sticky bottom-0 bg-background/95 backdrop-blur-sm border-t px-5 py-4">
        <Button
          onClick={handleAcknowledge}
          className="w-full h-12 text-base cursor-pointer transition-all"
        >
          I've read the instructions — Start scoring
        </Button>
      </div>
    </div>
  );
}
