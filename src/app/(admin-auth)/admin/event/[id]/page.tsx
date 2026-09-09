import { adminDb } from "@/lib/firebase-admin";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AppHeader } from "@/components/app-header";
import { EventManager } from "./event-manager";
import { StageManager } from "./stage-manager";
import { ExportButton } from "./export-button";

interface Props {
  params: Promise<{ id: string }>;
}

async function getEvent(id: string) {
  const doc = await adminDb.collection("events").doc(id).get();
  if (!doc.exists) return null;

  const data = doc.data()!;

  const participantsSnap = await adminDb
    .collection("events")
    .doc(id)
    .collection("participants")
    .orderBy("createdAt")
    .get();

  const participants = participantsSnap.docs.map((p) => ({
    id: p.id,
    ...(p.data() as any),
  }));

  const scoresSnap = await adminDb
    .collection("events")
    .doc(id)
    .collection("scores")
    .get();

  const judgeNames = new Set(
    scoresSnap.docs.map((d) => d.data().judgeName as string),
  );

  return {
    id: doc.id,
    name: data.name as string,
    date: data.date as string,
    qrToken: data.qrToken as string,
    status: data.status as string,
    stages: data.stages || [],
    participants,
    scores: scoresSnap.docs.map(d => ({id: d.id, ...d.data()})),
    scoreCount: scoresSnap.size,
    judgeCount: judgeNames.size,
  };
}

export default async function EventPage({ params }: Props) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) notFound();

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <AppHeader
        title={event.name}
        backLabel="Events"
        backHref="/admin/dashboard"
      />

      <div className="flex-1 p-5 max-w-full xl:max-w-7xl mx-auto w-full">
        {/* Stats */}
        <div className="mb-5">
          <p className="text-sm text-muted-foreground">
            <span className="tabular-nums">{event.participants.length}</span>{" "}
            participants ·{" "}
            <span className="tabular-nums">{event.judgeCount}</span> judges ·{" "}
            <span className="tabular-nums">{event.scoreCount}</span> scores
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap gap-2 mb-8">
          <Link href={`/admin/event/${event.id}/qr`} className="flex-1 min-w-[120px]">
            <Button variant="outline" className="w-full cursor-pointer">
              Print QR Sheet
            </Button>
          </Link>
          <Link
            href={`/event/${event.id}/leaderboard`}
            target="_blank"
            className="flex-1 min-w-[120px]"
          >
            <Button variant="outline" className="w-full cursor-pointer">
              Leaderboard ↗
            </Button>
          </Link>
          <ExportButton event={event} />
        </div>

        <div className="space-y-8">
          <StageManager eventId={event.id} initialStages={event.stages} />
          
          <EventManager
            eventId={event.id}
            initialParticipants={event.participants}
          />
        </div>
      </div>
    </div>
  );
}
