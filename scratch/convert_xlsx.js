const XLSX = require('xlsx');

const inputFile = 'final.xlsx';
const outputFile = 'final_Clean_Participants.xlsx';

const wb = XLSX.readFile(inputFile);
const sheetName = wb.SheetNames[0];
const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

const cleanedData = data.map(row => {
  return {
    "Team Name": row["2. Team Name"] || row["Team Name"] || "",
    "Project Title": row["9. Proposed Project / Innovation Title"] || row["Project Title"] || "",
    "Category": row["8. Select Your AI Innovation Track"] || row["Category"] || "",
    "3. College / Institution Name": row["3. College / Institution Name"] || "",
    "Member 1": row["5. Team Leader Name"] || "",
    "Member 2": row["21. Team Member 1 – Name & Student ID"] || "",
    "Member 3": row["22. Team Member 2 – Name & Student ID"] || "",
    "Member 4": row["23. Team Member 3 – Name & Student ID"] || "",
    "Member 5": row["24. Team Member 4 – Name & Student ID"] || ""
  };
});

const newWb = XLSX.utils.book_new();
const newWs = XLSX.utils.json_to_sheet(cleanedData);
XLSX.utils.book_append_sheet(newWb, newWs, "Cleaned Participants");

XLSX.writeFile(newWb, outputFile);
console.log(`Successfully wrote ${cleanedData.length} rows to ${outputFile}`);
