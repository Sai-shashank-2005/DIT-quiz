import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AppHeader } from "@/components/app-header";
import { clearSession } from "@/lib/actions/auth";
import { getAdminSession } from "@/lib/quiz/server/auth";
import { listAdminQuizzes } from "@/lib/quiz/server/quizzes";
import { DashboardClient } from "./dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const quizzes = await listAdminQuizzes(session.uid);

  async function handleLogout() {
    "use server";
    await clearSession();
    redirect("/admin/login");
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title="DIT Quiz"
        subtitle="Admin Dashboard"
        rightAction={
          <form action={handleLogout}>
            <button
              type="submit"
              className="text-sm text-primary font-medium cursor-pointer px-1.5 py-1 rounded-md hover:bg-primary/5 transition-colors"
            >
              Log out
            </button>
          </form>
        }
      />

      <div className="flex-1 p-5 max-w-full xl:max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">Quizzes</h2>
          <Link href="/admin/quiz/new">
            <Button size="sm" className="cursor-pointer">
              + New Quiz
            </Button>
          </Link>
        </div>

        <DashboardClient quizzes={quizzes} />
      </div>
    </div>
  );
}
