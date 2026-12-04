"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FadeIn } from "@/components/fade-in";
import type { QuizRecord } from "@/lib/quiz/server/quizzes";

export function DashboardClient({
  quizzes: initialQuizzes,
}: {
  quizzes: QuizRecord[];
}) {
  const [quizzes, setQuizzes] = useState(initialQuizzes);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<QuizRecord | null>(null);
  const [confirmDeleteAllArchived, setConfirmDeleteAllArchived] =
    useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  const archivedCount = quizzes.filter((q) => q.status === "archived").length;
  const filtered = quizzes.filter((q) =>
    q.title.toLowerCase().includes(search.toLowerCase()),
  );

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/quizzes/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        toast.error(body?.error?.message || "Delete failed");
      } else {
        const data = (await res.json()) as {
          archived?: boolean;
          deleted?: boolean;
        };
        if (data.archived) {
          setQuizzes((prev) =>
            prev.map((q) =>
              q.id === deleteTarget.id ? { ...q, status: "archived" } : q,
            ),
          );
          toast.success(
            `${deleteTarget.title} archived. Click Delete Permanently to remove all runs.`,
          );
        } else {
          setQuizzes((prev) => prev.filter((q) => q.id !== deleteTarget.id));
          toast.success(`${deleteTarget.title} permanently deleted`);
        }
        router.refresh();
      }
    } catch {
      toast.error("Delete failed");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  async function handleDeleteAllArchived() {
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/quizzes/archived", {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        toast.error(body?.error?.message || "Failed to delete archived quizzes");
      } else {
        const data = (await res.json()) as { deletedCount?: number };
        setQuizzes((prev) => prev.filter((q) => q.status !== "archived"));
        toast.success(
          `Permanently deleted ${data.deletedCount ?? archivedCount} archived quiz(zes)`,
        );
        router.refresh();
      }
    } catch {
      toast.error("Failed to delete archived quizzes");
    } finally {
      setDeleting(false);
      setConfirmDeleteAllArchived(false);
    }
  }

  if (quizzes.length === 0) {
    return (
      <FadeIn>
        <div className="text-center py-20 space-y-4">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
            <svg
              className="w-8 h-8 text-muted-foreground"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-medium">No quizzes yet</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Create your first live MCQ quiz to get started.
            </p>
          </div>
          <Link href="/admin/quiz/new">
            <Button className="mt-2 cursor-pointer">
              Create your first quiz →
            </Button>
          </Link>
        </div>
      </FadeIn>
    );
  }

  return (
    <div className="space-y-4">
      <FadeIn>
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <Input
            placeholder="Search quizzes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-12 md:h-14 text-base md:text-lg rounded-xl shadow-sm focus-visible:ring-primary/30 bg-background/60 backdrop-blur-md flex-1"
          />
          {archivedCount > 0 && (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setConfirmDeleteAllArchived(true)}
              className="h-12 md:h-14 px-4 shrink-0 cursor-pointer"
            >
              Delete All Archived ({archivedCount})
            </Button>
          )}
        </div>
      </FadeIn>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">
          No quizzes match &ldquo;{search}&rdquo;
        </p>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {filtered.map((quiz) => (
              <motion.div
                key={quiz.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -50 }}
                transition={{ duration: 0.2 }}
              >
                <Card className="hover:border-primary/40 hover:shadow-md transition-all">
                  <CardHeader className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/admin/quiz/${quiz.id}`}
                        className="flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <CardTitle className="text-base md:text-lg">
                            {quiz.title}
                          </CardTitle>
                          <Badge
                            variant={
                              quiz.status === "published"
                                ? "default"
                                : "secondary"
                            }
                            className="text-xs capitalize"
                          >
                            {quiz.status}
                          </Badge>
                        </div>
                        <CardDescription className="text-xs md:text-sm mt-1">
                          {quiz.draftQuestionCount} draft question(s) ·{" "}
                          {quiz.settings.defaultDurationSec}s default timer ·{" "}
                          {quiz.settings.rankingMode === "average"
                            ? "Team Average"
                            : "Team Sum"}
                        </CardDescription>
                      </Link>
                      <div className="flex items-center gap-2 shrink-0">
                        <Link href={`/admin/quiz/${quiz.id}`}>
                          <Button
                            size="sm"
                            variant="outline"
                            className="cursor-pointer"
                          >
                            Manage
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive cursor-pointer"
                          onClick={() => setDeleteTarget(quiz)}
                        >
                          {quiz.status === "archived"
                            ? "Delete Permanently"
                            : "Delete"}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {deleteTarget?.status === "archived"
                ? "Permanently Delete Archived Quiz?"
                : "Delete Quiz?"}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget?.status === "archived"
                ? `This will permanently delete "${deleteTarget?.title}" and all of its runs, student responses, and leaderboards. This cannot be undone.`
                : `This will delete "${deleteTarget?.title}" (or archive it if runs already exist).`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Confirm"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmDeleteAllArchived}
        onOpenChange={(open) => !open && setConfirmDeleteAllArchived(false)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete All Archived Quizzes?</DialogTitle>
            <DialogDescription>
              This will permanently delete all {archivedCount} archived
              quiz(zes) along with their runs, answers, and leaderboards. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteAllArchived(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAllArchived}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : `Delete ${archivedCount} Archived`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
