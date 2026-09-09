"use client";

import { Button } from "@/components/ui/button";
import * as XLSX from "xlsx";
import { aggregateScores } from "@/lib/aggregate";

export function ExportButton({ event }: { event: any }) {
  const handleExport = () => {
    const participantScores = aggregateScores(event.scores || []);
    
    const rows = event.participants.map((p: any) => {
      const ps = participantScores.get(p.id);
      
      const row: any = {
        "Name": p.name,
        "Project Title": p.projectTitle,
        "Type": p.type,
        "Members": p.members?.join(", "),
        "Category": p.projectCategory,
      };

      if (ps) {
        let total = 0;
        event.stages?.forEach((stage: any) => {
          const stageScore = ps.stages[stage.id];
          row[`${stage.name} (Avg)`] = stageScore ? stageScore.finalScore : 0;
          total += stageScore ? stageScore.finalScore : 0;
        });
        row["Grand Total"] = ps.grandTotal;
        row["Judges"] = ps.judgeCount;
      } else {
        event.stages?.forEach((stage: any) => {
          row[`${stage.name} (Avg)`] = 0;
        });
        row["Grand Total"] = 0;
        row["Judges"] = 0;
      }
      
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Results");
    XLSX.writeFile(workbook, `${event.name}_Results.xlsx`);
  };

  return (
    <Button onClick={handleExport} variant="outline" className="w-full cursor-pointer min-w-[120px]">
      Export to XLSX
    </Button>
  );
}
