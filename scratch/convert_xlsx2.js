const XLSX = require('xlsx');

const inputFile = 'final.xlsx';
const outputFile = 'final_Clean_Participants.xlsx';

const wb = XLSX.readFile(inputFile);
const sheetName = wb.SheetNames[0];
const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

function cleanName(str) {
  if (!str) return "";
  let cleaned = String(str).split(/[\(&]/)[0].trim();
  
  // Remove trailing dash followed by numbers
  cleaned = cleaned.replace(/\s*\-\s*\d.*$/, '');
  // Remove trailing ID text
  cleaned = cleaned.replace(/\s*ID.*$/i, '');
  // Remove space followed by 4+ digits
  cleaned = cleaned.replace(/\s+\d{4,}.*$/, '');
  // Remove trailing dash followed by alphanumeric (e.g. -DIT003)
  cleaned = cleaned.replace(/\s*\-\s*[A-Za-z0-9]+$/, '');
  
  // Extra cleanup for trailing dashes or commas
  cleaned = cleaned.replace(/[\-,]+$/, '');
  
  return cleaned.trim();
}

const cleanedData = data.map(row => {
  const result = {
    "Team Name": row["2. Team Name"] || row["Team Name"] || "",
    "Project Title": row["9. Proposed Project / Innovation Title"] || row["Project Title"] || "",
    "Category": row["8. Select Your AI Innovation Track"] || row["Category"] || "",
    "3. College / Institution Name": row["3. College / Institution Name"] || "",
  };
  
  const m1 = cleanName(row["21. Team Member 1 – Name & Student ID"] || "");
  const m2 = cleanName(row["22. Team Member 2 – Name & Student ID"] || "");
  const m3 = cleanName(row["23. Team Member 3 – Name & Student ID"] || "");
  const m4 = cleanName(row["24. Team Member 4 – Name & Student ID"] || "");
  
  if (m1) result["Member 1"] = m1;
  if (m2) result["Member 2"] = m2;
  if (m3) result["Member 3"] = m3;
  if (m4) result["Member 4"] = m4;
  
  return result;
});

const newWb = XLSX.utils.book_new();
const newWs = XLSX.utils.json_to_sheet(cleanedData);
XLSX.utils.book_append_sheet(newWb, newWs, "Cleaned Participants");

XLSX.writeFile(newWb, outputFile);
console.log(`Successfully wrote ${cleanedData.length} rows to ${outputFile}`);
