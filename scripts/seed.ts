/**
 * Seed script for Firebase Emulator
 * Run: npx tsx scripts/seed.ts
 */

import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";

const app = initializeApp({ projectId: "demo-project" });
const db = getFirestore(app);
const auth = getAuth(app);

async function seed() {
  console.log("Seeding Firebase Emulator...\n");

  // Create admin user
  let adminUser;
  try {
    adminUser = await auth.createUser({
      email: "admin@stemscore.app",
      password: "password123",
      displayName: "Admin",
    });
    console.log("✓ Created admin user: admin@stemscore.app / password123");
  } catch {
    adminUser = await auth.getUserByEmail("admin@stemscore.app");
    console.log("✓ Admin user already exists");
  }

  // Create event with dynamic stages
  const eventRef = db.collection("events").doc("event-1");
  const stage1Id = "stage-1";
  const stage2Id = "stage-2";

  await eventRef.set({
    name: "Spring Science Fair 2026",
    date: "2026-04-15",
    status: "active",
    qrToken: "fair2026",
    adminUid: adminUser.uid,
    leaderboardMode: "live",
    createdAt: new Date().toISOString(),
    stages: [
      {
        id: stage1Id,
        name: "Stage 1",
        enabled: true,
        criteria: [
          { id: "c1", name: "Innovation", maxPoints: 20 },
          { id: "c2", name: "Execution", maxPoints: 25 },
        ]
      },
      {
        id: stage2Id,
        name: "Stage 2",
        enabled: true,
        criteria: [
          { id: "c3", name: "Presentation", maxPoints: 30 },
          { id: "c4", name: "Impact", maxPoints: 25 },
        ]
      }
    ]
  });
  console.log("✓ Created event: Spring Science Fair 2026 (token: fair2026)");

  // Create participants (mix of teams and individuals)
  const participants = [
    {
      id: "p1",
      name: "Team Rocket",
      projectTitle: "Volcano Simulation",
      grade: "6th",
      type: "team",
      members: ["James P.", "Jessie M.", "Meowth T."],
    },
    {
      id: "p2",
      name: "Solar Sisters",
      projectTitle: "Solar Panel Optimizer",
      grade: "8th",
      type: "team",
      members: ["Lily Chen", "Maya Patel"],
    },
  ];

  for (const p of participants) {
    await eventRef.collection("participants").doc(p.id).set({
      name: p.name,
      projectTitle: p.projectTitle,
      grade: p.grade,
      type: p.type,
      members: p.members,
      createdAt: new Date().toISOString(),
    });
  }
  console.log(`✓ Created ${participants.length} participants`);

  // Create scores from 3 judges
  const judges = ["Dr. Martinez", "Prof. Chen", "Ms. Johnson"];
  
  let scoreCount = 0;
  for (const participantId of participants.map(p => p.id)) {
    for (let j = 0; j < judges.length; j++) {
      // Stage 1 Score
      const s1CriteriaScores = {
        "c1": Math.floor(Math.random() * 5) + 15,
        "c2": Math.floor(Math.random() * 5) + 20,
      };
      const s1Total = s1CriteriaScores["c1"] + s1CriteriaScores["c2"];
      const s1ScoreId = `${stage1Id}_${judges[j].toLowerCase().replace(/\s+/g, "-")}_${participantId}`;

      await eventRef.collection("scores").doc(s1ScoreId).set({
        participantId,
        judgeName: judges[j],
        stageId: stage1Id,
        criteriaScores: s1CriteriaScores,
        feedback: "Great job in Stage 1!",
        total: s1Total,
        submittedAt: new Date().toISOString(),
      });
      scoreCount++;

      // Stage 2 Score
      const s2CriteriaScores = {
        "c3": Math.floor(Math.random() * 5) + 25,
        "c4": Math.floor(Math.random() * 5) + 20,
      };
      const s2Total = s2CriteriaScores["c3"] + s2CriteriaScores["c4"];
      const s2ScoreId = `${stage2Id}_${judges[j].toLowerCase().replace(/\s+/g, "-")}_${participantId}`;

      await eventRef.collection("scores").doc(s2ScoreId).set({
        participantId,
        judgeName: judges[j],
        stageId: stage2Id,
        criteriaScores: s2CriteriaScores,
        feedback: "Awesome presentation in Stage 2!",
        total: s2Total,
        submittedAt: new Date().toISOString(),
      });
      scoreCount++;
    }
  }
  console.log(`✓ Created ${scoreCount} scores from ${judges.length} judges`);

  console.log("\n✅ Seed complete!");
  console.log("   Admin login: admin@stemscore.app / password123");
  console.log("   Judge URL:   http://localhost:3000/score/fair2026");
  console.log("   Emulator UI: http://localhost:4000");
}

seed().catch(console.error);
