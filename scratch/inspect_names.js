const XLSX = require('xlsx');

const wb = XLSX.readFile('final.xlsx');
const sheetName = wb.SheetNames[0];
const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

for(let i = 0; i < Math.min(5, data.length); i++) {
  console.log("Row", i);
  console.log("  TM1:", data[i]["21. Team Member 1 – Name & Student ID"]);
  console.log("  TM2:", data[i]["22. Team Member 2 – Name & Student ID"]);
}
