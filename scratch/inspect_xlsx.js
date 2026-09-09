const XLSX = require('xlsx');

function inspect(file) {
  console.log(`\n--- Inspecting ${file} ---`);
  const wb = XLSX.readFile(file);
  const sheetName = wb.SheetNames[0];
  console.log(`Sheet: ${sheetName}`);
  const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });
  if (data.length > 0) {
    console.log("Headers:", Object.keys(data[0]));
    console.log("First row:", data[0]);
  } else {
    console.log("Empty sheet");
  }
}

inspect('final.xlsx');
inspect('Clean_Participants.xlsx');
