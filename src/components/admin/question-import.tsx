"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { OptionId } from "@/lib/quiz/schemas";
import type {
  ImportRowError,
  ImportWarning,
} from "@/lib/quiz/xlsx-parser";

export interface PreviewQuestionRow {
  externalId: string | null;
  prompt: string;
  options: { id: OptionId; text: string }[];
  correctOptionId: OptionId;
  durationSec?: number | null;
  points?: number | null;
  explanation?: string | null;
}

interface QuestionImportDialogProps {
  quizId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCommitted: () => void;
}

export function QuestionImportDialog({
  quizId,
  open,
  onOpenChange,
  onCommitted,
}: QuestionImportDialogProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [previewId, setPreviewId] = useState<string>("");
  const [checksum, setChecksum] = useState<string>("");
  const [rows, setRows] = useState<PreviewQuestionRow[]>([]);
  const [errors, setErrors] = useState<ImportRowError[]>([]);
  const [warnings, setWarnings] = useState<ImportWarning[]>([]);

  function resetState() {
    setPreviewId("");
    setChecksum("");
    setRows([]);
    setErrors([]);
    setWarnings([]);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrors([]);
    setWarnings([]);
    setRows([]);
    setPreviewId("");
    setChecksum("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`/api/admin/quizzes/${quizId}/imports/preview`, {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        ok?: boolean;
        previewId?: string;
        checksum?: string;
        rows?: PreviewQuestionRow[];
        errors?: ImportRowError[];
        warnings?: ImportWarning[];
        error?: { message?: string };
      };

      if (!res.ok || data.ok === false) {
        if (data.errors && data.errors.length > 0) {
          setErrors(data.errors);
          toast.error(`Validation failed with ${data.errors.length} error(s)`);
        } else {
          toast.error(data.error?.message || "Failed to parse workbook");
        }
        return;
      }

      setPreviewId(data.previewId || "");
      setChecksum(data.checksum || "");
      setRows(data.rows || []);
      setWarnings(data.warnings || []);
      toast.success(`Validated ${data.rows?.length ?? 0} question(s)`);
    } catch {
      toast.error("Failed to upload workbook");
    } finally {
      setUploading(false);
    }
  }

  async function handleCommit() {
    if (!previewId || !checksum) return;
    setCommitting(true);
    try {
      const res = await fetch(`/api/admin/quizzes/${quizId}/imports/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ previewId, checksum, mode }),
      });
      const data = (await res.json()) as {
        count?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        toast.error(data.error?.message || "Import commit failed");
        return;
      }
      toast.success(`Imported questions (${data.count ?? rows.length} total in draft)`);
      resetState();
      onOpenChange(false);
      onCommitted();
    } catch {
      toast.error("Import commit failed");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetState();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-3xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Questions (.xlsx)</DialogTitle>
          <DialogDescription>
            Upload a validated Excel workbook with a &ldquo;Questions&rdquo; sheet.
            No partial imports are committed if any row has errors.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`/api/admin/quizzes/${quizId}/imports/template`}
              className="inline-flex items-center justify-center rounded-lg border border-input bg-background px-3 py-2 text-xs font-medium hover:bg-muted transition-colors"
            >
              Download Template (.xlsx)
            </a>

            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              onChange={handleFileSelect}
              disabled={uploading || committing}
              className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:text-xs file:font-medium file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
            />
          </div>

          {uploading && (
            <p className="text-sm text-muted-foreground">
              Validating workbook...
            </p>
          )}

          {errors.length > 0 && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 space-y-2">
              <p className="text-xs font-semibold text-destructive">
                {errors.length} Validation Error(s)
              </p>
              <div className="max-h-48 overflow-y-auto space-y-1 text-xs">
                {errors.map((err, i) => (
                  <div key={i} className="flex gap-2">
                    <span className="font-mono font-semibold shrink-0">
                      Row {err.row} ({err.column}):
                    </span>
                    <span>{err.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 space-y-1 text-xs text-amber-900">
              <p className="font-semibold">{warnings.length} Duplicate Warning(s)</p>
              {warnings.map((w, i) => (
                <div key={i}>
                  Row {w.row}: {w.message}
                </div>
              ))}
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{rows.length} ready</Badge>
                  <span className="text-xs text-muted-foreground">
                    Preview before committing to draft
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={mode === "replace"}
                      onChange={() => setMode("replace")}
                    />
                    Replace draft
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={mode === "append"}
                      onChange={() => setMode("append")}
                    />
                    Append to draft
                  </label>
                </div>
              </div>

              <div className="border rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 sticky top-0">
                    <tr className="text-left">
                      <th className="p-2">#</th>
                      <th className="p-2">Question</th>
                      <th className="p-2">Options</th>
                      <th className="p-2">Key</th>
                      <th className="p-2">Time</th>
                      <th className="p-2">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((r, idx) => (
                      <tr key={idx} className="align-top">
                        <td className="p-2 font-mono">{idx + 1}</td>
                        <td className="p-2 font-medium max-w-xs">{r.prompt}</td>
                        <td className="p-2 text-muted-foreground space-y-0.5">
                          {r.options.map((o) => (
                            <div key={o.id}>
                              <span className="font-mono font-semibold">
                                {o.id}:
                              </span>{" "}
                              {o.text}
                            </div>
                          ))}
                        </td>
                        <td className="p-2 font-mono font-bold text-emerald-700">
                          {r.correctOptionId}
                        </td>
                        <td className="p-2 font-mono">
                          {r.durationSec ?? "Default"}
                        </td>
                        <td className="p-2 font-mono">
                          {r.points ?? "Default"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter showCloseButton>
          <Button
            onClick={handleCommit}
            disabled={!previewId || rows.length === 0 || committing}
            className="cursor-pointer"
          >
            {committing
              ? "Importing..."
              : `Commit ${rows.length || ""} Question(s)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
