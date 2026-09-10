const XLSX = require('xlsx');

const wb = XLSX.readFile('final_Clean_Participants.xlsx');
const sheetName = wb.SheetNames[0];
const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

if (data.length > 0) {
  console.log("Headers:", Object.keys(data[0]));
  console.log("First row:", data[0]);
} else {
  console.log("Empty sheet");
}
