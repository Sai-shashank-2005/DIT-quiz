"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateEventStages } from "@/lib/actions/events";
import { toast } from "sonner";
import { FadeIn } from "@/components/fade-in";
import { nanoid } from "nanoid";

export function StageManager({ eventId, initialStages }: { eventId: string; initialStages: any[] }) {
  const [stages, setStages] = useState(initialStages || []);
  const [isSaving, setIsSaving] = useState(false);

  const addStage = () => {
    setStages([
      ...stages,
      {
        id: nanoid(),
        name: `Stage ${stages.length + 1}`,
        enabled: true,
        criteria: [{ id: nanoid(), name: "New Criteria", maxPoints: 100 }],
      },
    ]);
  };

  const updateStage = (stageId: string, updates: any) => {
    setStages(stages.map((s) => (s.id === stageId ? { ...s, ...updates } : s)));
  };

  const removeStage = (stageId: string) => {
    setStages(stages.filter((s) => s.id !== stageId));
  };

  const addCriteria = (stageId: string) => {
    setStages(
      stages.map((s) => {
        if (s.id === stageId) {
          return {
            ...s,
            criteria: [...s.criteria, { id: nanoid(), name: "New Criteria", maxPoints: 20 }],
          };
        }
        return s;
      })
    );
  };

  const updateCriteria = (stageId: string, criteriaId: string, updates: any) => {
    setStages(
      stages.map((s) => {
        if (s.id === stageId) {
          return {
            ...s,
            criteria: s.criteria.map((c: any) => (c.id === criteriaId ? { ...c, ...updates } : c)),
          };
        }
        return s;
      })
    );
  };

  const removeCriteria = (stageId: string, criteriaId: string) => {
    setStages(
      stages.map((s) => {
        if (s.id === stageId) {
          return {
            ...s,
            criteria: s.criteria.filter((c: any) => c.id !== criteriaId),
          };
        }
        return s;
      })
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    const result = await updateEventStages(eventId, stages);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Stages saved successfully");
    }
    setIsSaving(false);
  };

  return (
    <FadeIn>
      <div className="bg-card border rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Scoring Stages & Criteria</h2>
          <Button onClick={addStage} variant="outline" size="sm">+ Add Stage</Button>
        </div>

        {stages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No stages configured. Add one to start scoring.</p>
        ) : (
          <div className="space-y-6">
            {stages.map((stage) => (
              <div key={stage.id} className="border rounded-lg p-4 bg-muted/20">
                <div className="flex items-center gap-3 mb-4">
                  <Input
                    value={stage.name}
                    onChange={(e) => updateStage(stage.id, { name: e.target.value })}
                    className="font-medium max-w-[200px]"
                  />
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stage.enabled}
                      onChange={(e) => updateStage(stage.id, { enabled: e.target.checked })}
                      className="rounded border-gray-300"
                    />
                    Enabled
                  </label>
                  <Button variant="ghost" size="sm" onClick={() => removeStage(stage.id)} className="ml-auto text-destructive">
                    Remove Stage
                  </Button>
                </div>

                <div className="space-y-3 pl-4 border-l-2 border-primary/20">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-muted-foreground">Criteria</h3>
                    <Button variant="ghost" size="sm" onClick={() => addCriteria(stage.id)}>
                      + Add Criteria
                    </Button>
                  </div>
                  
                  {stage.criteria.map((c: any) => (
                    <div key={c.id} className="flex items-center gap-2">
                      <Input
                        value={c.name}
                        onChange={(e) => updateCriteria(stage.id, c.id, { name: e.target.value })}
                        placeholder="Criteria Name"
                        className="flex-1"
                      />
                      <Input
                        type="number"
                        value={c.maxPoints}
                        onChange={(e) => updateCriteria(stage.id, c.id, { maxPoints: Number(e.target.value) })}
                        className="w-24"
                        min={1}
                      />
                      <Button variant="ghost" size="icon" onClick={() => removeCriteria(stage.id, c.id)} className="text-muted-foreground shrink-0">
                        ×
                      </Button>
                    </div>
                  ))}
                  
                  <div className="text-xs text-muted-foreground pt-1">
                    Total max points: {stage.criteria.reduce((sum: number, c: any) => sum + (c.maxPoints || 0), 0)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6">
          <Button onClick={handleSave} disabled={isSaving} className="w-full sm:w-auto">
            {isSaving ? "Saving..." : "Save Stages Configuration"}
          </Button>
        </div>
      </div>
    </FadeIn>
  );
}
