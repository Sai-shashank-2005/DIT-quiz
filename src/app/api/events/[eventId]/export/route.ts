import { adminDb } from "@/lib/firebase-admin";
import { getSessionUid } from "@/lib/actions/auth";
import { aggregateScores } from "@/lib/aggregate";
import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> }
) {
  const uid = await getSessionUid();
  if (!uid) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { eventId } = await params;

  try {
    const [participantsSnap, scoresSnap, eventSnap] = await Promise.all([
      adminDb.collection("events").doc(eventId).collection("participants").get(),
      adminDb.collection("events").doc(eventId).collection("scores").get(),
      adminDb.collection("events").doc(eventId).get(),
    ]);

    const eventData = eventSnap.data() || {};
    const stages = eventData.stages || [];

    const participants = new Map();
    participantsSnap.docs.forEach((doc) => {
      participants.set(doc.id, doc.data());
    });

    const scores = scoresSnap.docs.map((doc) => ({
      participantId: doc.data().participantId,
      judgeName: doc.data().judgeName,
      stageId: doc.data().stageId || "default",
      criteriaScores: doc.data().criteriaScores || {},
      feedback: doc.data().feedback,
      total: doc.data().total || 0,
      noShow: doc.data().noShow,
    }));

    const aggregated = aggregateScores(scores);

    // Build the rows
    const rows = [];
    for (const [pId, pData] of participants.entries()) {
      const scoreData = aggregated.get(pId);
      
      let membersStr = "";
      if (pData.members && Array.isArray(pData.members)) {
        membersStr = pData.members.join(", ");
      }

      const row: any = {
        "Team Name": pData.name || "",
        "Project Title": pData.projectTitle || "",
        "Category": pData.projectCategory || "",
        "Type": pData.type || "",
        "Members": membersStr,
      };

      if (scoreData) {
        stages.forEach((stage: any) => {
          const stageScore = scoreData.stages[stage.id];
          row[`${stage.name} (Avg)`] = stageScore ? stageScore.finalScore : 0;
        });
        row["Grand Total"] = scoreData.grandTotal;
        row["Judge Count"] = scoreData.judgeCount;
        row["Feedback"] = (scoreData.feedbacks || []).map((f: any) => `${f.judgeName}: ${f.text}`).join(" | ");
      } else {
        stages.forEach((stage: any) => {
          row[`${stage.name} (Avg)`] = 0;
        });
        row["Grand Total"] = 0;
        row["Judge Count"] = 0;
        row["Feedback"] = "";
      }

      rows.push(row);
    }

    // Sort by Total Score descending
    rows.sort((a, b) => b["Grand Total"] - a["Grand Total"]);

    // Assign Ranks
    rows.forEach((row, index) => {
      (row as any)["Rank"] = index + 1;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Leaderboard Results");

    // Write to buffer
    const buf = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Disposition": `attachment; filename="Hackathon_Results_${eventId}.xlsx"`,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  } catch (error) {
    console.error("Export Error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
