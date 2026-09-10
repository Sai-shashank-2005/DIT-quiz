import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import * as XLSX from "xlsx";

process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";

const app = initializeApp({ projectId: "demo-project" });
const db = getFirestore(app);

async function importData() {
  console.log("Reading Excel files...");
  const cleanWb = XLSX.readFile("final_Clean_Participants.xlsx");
  const cleanData = XLSX.utils.sheet_to_json<any>(cleanWb.Sheets[cleanWb.SheetNames[0]], { defval: "" });

  const rawWb = XLSX.readFile("final.xlsx");
  const rawData = XLSX.utils.sheet_to_json<any>(rawWb.Sheets[rawWb.SheetNames[0]], { defval: "" });

  console.log(`Found ${cleanData.length} records. Importing to Firestore...`);
  
  const eventRef = db.collection("events").doc("event-1");
  const participantsRef = eventRef.collection("participants");
  
  let count = 0;

  for (let i = 0; i < cleanData.length; i++) {
    const cleanRow = cleanData[i];
    const rawRow = rawData[i] || {}; // Assuming same order
    
    const registrationNumber = cleanRow["Registration ID"] || "";
    const name = cleanRow["Team Name"] || `Team ${i+1}`;
    const projectTitle = cleanRow["Project Title"] || "";
    const projectCategory = cleanRow["Category"] || "";
    
    const members = [];
    if (cleanRow["Member 1"]) members.push(cleanRow["Member 1"]);
    if (cleanRow["Member 2"]) members.push(cleanRow["Member 2"]);
    if (cleanRow["Member 3"]) members.push(cleanRow["Member 3"]);
    if (cleanRow["Member 4"]) members.push(cleanRow["Member 4"]);
    if (cleanRow["Member 5"]) members.push(cleanRow["Member 5"]);
    
    // Extract description & summary from original dataset
    const description = rawRow["10. What problem are you trying to solve?"] || "";
    const summary = rawRow["12. What is your proposed solution?"] || "";
    
    const participantId = registrationNumber ? registrationNumber.toLowerCase().replace(/[^a-z0-9]/g, '-') : `p${i+1}`;

    await participantsRef.doc(participantId).set({
      name,
      projectTitle,
      type: members.length > 1 ? "team" : "individual",
      members,
      projectCategory,
      registrationNumber,
      description,
      summary,
      createdAt: new Date().toISOString(),
    });
    count++;
  }
  
  console.log(`✅ Successfully imported ${count} participants to event-1!`);
}

importData().catch(console.error);
