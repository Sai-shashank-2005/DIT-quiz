const XLSX = require('xlsx');
const wb = XLSX.readFile('final.xlsx');
const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });

function cleanName(str) {
  if (!str) return "";
  let cleaned = str.split(/[\(&]/)[0].trim(); // split on ( or &
  
  // Remove " - anything", " -anything", "- anything"
  // But wait, what if name has dash? "Mary-Jane"?
  // Usually IDs are numbers or alphanumeric like AM2513, DIT-003, 1321011026.
  // Let's just match common separators:
  cleaned = cleaned.replace(/\s*\-\s*\d+.*$/, ''); // " - 123..." or "-123..."
  cleaned = cleaned.replace(/\s*\-?\s*ID\-\d+.*$/, ''); // " ID-123..."
  cleaned = cleaned.replace(/\s+\d{6,}.*$/, ''); // " 123456..." (long numbers separated by space)
  cleaned = cleaned.replace(/\s*\-\s*[A-Z0-9]+$/, ''); // " - AM123"
  
  // Try one more basic regex: match name part
  return cleaned.trim();
}

for(let i = 0; i < Math.min(20, data.length); i++) {
  const orig = data[i]["21. Team Member 1 – Name & Student ID"];
  console.log(`${orig}  =>  ${cleanName(orig)}`);
}
