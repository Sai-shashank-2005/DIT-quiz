"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  OPTION_IDS,
  type OptionId,
  type QuestionInput,
} from "@/lib/quiz/schemas";

export interface EditableQuestion extends QuestionInput {
  id?: string;
}

interface QuestionManagerProps {
  quizId: string;
  revision: number;
  defaultDurationSec: number;
  defaultPoints: number;
  initialQuestions: EditableQuestion[];
  onSaved: (nextRevision: number) => void;
}

function createEmptyQuestion(): EditableQuestion {
  return {
    prompt: "",
    options: [
      { id: "A", text: "" },
      { id: "B", text: "" },
      { id: "C", text: "" },
      { id: "D", text: "" },
    ],
    correctOptionId: "A",
    durationSec: null,
    points: null,
    explanation: "",
  };
}

export function QuestionManager({
  quizId,
  revision,
  defaultDurationSec,
  defaultPoints,
  initialQuestions,
  onSaved,
}: QuestionManagerProps) {
  const [questions, setQuestions] =
    useState<EditableQuestion[]>(initialQuestions);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  function updateAt(index: number, patch: Partial<EditableQuestion>) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q)),
    );
    setDirty(true);
  }

  function updateOption(index: number, optId: OptionId, text: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q;
        return {
          ...q,
          options: q.options.map((o) => (o.id === optId ? { ...o, text } : o)),
        };
      }),
    );
    setDirty(true);
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setDirty(true);
  }

  function remove(index: number) {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
    setDirty(true);
  }

  function addQuestion() {
    setQuestions((prev) => [...prev, createEmptyQuestion()]);
    setDirty(true);
  }

  async function handleSave() {
    if (questions.length === 0) {
      toast.error("Add at least one question before saving");
      return;
    }
    setSaving(true);
    try {
      const payload = questions.map((q) => ({
        ...(q.id ? { id: q.id } : {}),
        prompt: q.prompt,
        options: q.options,
        correctOptionId: q.correctOptionId,
        durationSec: q.durationSec ?? null,
        points: q.points ?? null,
        explanation: q.explanation?.trim() ? q.explanation.trim() : null,
      }));

      const res = await fetch(`/api/admin/quizzes/${quizId}/questions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: payload,
          expectedRevision: revision,
        }),
      });
      const data = (await res.json()) as {
        revision?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to save questions");
        return;
      }
      setDirty(false);
      toast.success(`Saved ${questions.length} draft question(s)`);
      onSaved(data.revision ?? revision + 1);
    } catch {
      toast.error("Failed to save questions");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold">
            Draft Questions ({questions.length})
          </h3>
          {dirty && <Badge variant="destructive">Unsaved changes</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addQuestion}
            className="cursor-pointer"
          >
            + Add Question
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving || questions.length === 0}
            className="cursor-pointer"
          >
            {saving ? "Saving..." : "Save Draft Questions"}
          </Button>
        </div>
      </div>

      {questions.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No draft questions yet. Import an .xlsx workbook or add a question
            manually.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <Card key={q.id ?? `new-${idx}`}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold">
                    Question {idx + 1}
                  </CardTitle>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={idx === questions.length - 1}
                      onClick={() => move(idx, 1)}
                    >
                      ↓
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => remove(idx)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Prompt</Label>
                  <Textarea
                    value={q.prompt}
                    onChange={(e) => updateAt(idx, { prompt: e.target.value })}
                    placeholder="Enter question prompt..."
                    rows={2}
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {OPTION_IDS.map((optId) => {
                    const opt = q.options.find((o) => o.id === optId) ?? {
                      id: optId,
                      text: "",
                    };
                    const isCorrect = q.correctOptionId === optId;
                    return (
                      <div
                        key={optId}
                        className={`p-2.5 rounded-lg border space-y-1.5 ${
                          isCorrect
                            ? "border-emerald-500 bg-emerald-50/50"
                            : "border-border"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Label className="font-mono text-xs font-semibold">
                            Option {optId}
                          </Label>
                          <label className="flex items-center gap-1 text-xs cursor-pointer">
                            <input
                              type="radio"
                              name={`correct-${idx}`}
                              checked={isCorrect}
                              onChange={() =>
                                updateAt(idx, { correctOptionId: optId })
                              }
                            />
                            Correct
                          </label>
                        </div>
                        <Input
                          value={opt.text}
                          onChange={(e) =>
                            updateOption(idx, optId, e.target.value)
                          }
                          placeholder={`Option ${optId} text`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Time Override (sec, default {defaultDurationSec}s)
                    </Label>
                    <Input
                      type="number"
                      min={5}
                      max={300}
                      value={q.durationSec ?? ""}
                      onChange={(e) =>
                        updateAt(idx, {
                          durationSec: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      placeholder={String(defaultDurationSec)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Points Override (default {defaultPoints})
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={10000}
                      value={q.points ?? ""}
                      onChange={(e) =>
                        updateAt(idx, {
                          points: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      placeholder={String(defaultPoints)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Explanation (optional)</Label>
                    <Input
                      value={q.explanation ?? ""}
                      onChange={(e) =>
                        updateAt(idx, { explanation: e.target.value })
                      }
                      placeholder="Shown after reveal"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
