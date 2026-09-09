const XLSX = require('xlsx');
const wb = XLSX.readFile('final.xlsx');
const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });

function cleanName(str) {
  if (!str) return "";
  let cleaned = str.split(/ \- | \& |\(/)[0].trim();
  cleaned = cleaned.split('(')[0].trim();
  return cleaned;
}

for(let i = 0; i < Math.min(20, data.length); i++) {
  const orig = data[i]["21. Team Member 1 – Name & Student ID"];
  console.log(`${orig}  =>  ${cleanName(orig)}`);
}
