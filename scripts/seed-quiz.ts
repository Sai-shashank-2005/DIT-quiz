/**
 * Synthetic seed script for Firebase Emulator
 * Run: npm run seed
 */

import crypto from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";

const app = initializeApp({ projectId: "demo-project" });
const auth = getAuth(app);
const db = getFirestore(app);

async function seedQuiz() {
  console.log("Seeding Live Quiz Emulator...\n");

  const email = "admin@quiz.app";
  const password = "password123";
  let adminUser;
  try {
    adminUser = await auth.createUser({
      email,
      password,
      displayName: "Quiz Organizer",
    });
  } catch {
    adminUser = await auth.getUserByEmail(email);
  }
  await auth.setCustomUserClaims(adminUser.uid, { admin: true });
  console.log(`✓ Admin ready (${email} / ${password}, admin claim set)`);

  const quizRef = db.collection("quizzes").doc("quiz-demo-1");
  const versionRef = quizRef.collection("versions").doc("ver-1");
  const runRef = quizRef.collection("runs").doc("run-demo-1");

  const questions = [
    {
      id: "q1",
      order: 0,
      prompt: "What does CPU stand for?",
      options: [
        { id: "A", text: "Central Processing Unit" },
        { id: "B", text: "Computer Personal Unit" },
        { id: "C", text: "Central Power Utility" },
        { id: "D", text: "Control Processing User" },
      ],
      correctOptionId: "A",
      durationSec: 30,
      points: 100,
      explanation: "CPU executes computer instructions.",
    },
    {
      id: "q2",
      order: 1,
      prompt: "Which protocol secures web traffic?",
      options: [
        { id: "A", text: "FTP" },
        { id: "B", text: "HTTP" },
        { id: "C", text: "HTTPS" },
        { id: "D", text: "SMTP" },
      ],
      correctOptionId: "C",
      durationSec: 20,
      points: 100,
      explanation: "HTTPS uses TLS encryption.",
    },
    {
      id: "q3",
      order: 2,
      prompt: "What is the time complexity of binary search?",
      options: [
        { id: "A", text: "O(n)" },
        { id: "B", text: "O(log n)" },
        { id: "C", text: "O(n^2)" },
        { id: "D", text: "O(1)" },
      ],
      correctOptionId: "B",
      durationSec: 25,
      points: 100,
      explanation: "Binary search halves the search interval each step.",
    },
  ];

  const settings = {
    defaultDurationSec: 30,
    defaultPoints: 100,
    rankingMode: "average",
    teamNames: { "1": "Team Alpha", "2": "Team Beta" },
    showCorrectness: "after_end",
    allowLateJoin: false,
  };

  const now = Timestamp.now();
  await quizRef.set({
    title: "DIT Tech Quiz 2026",
    ownerUid: adminUser.uid,
    status: "published",
    revision: 1,
    currentVersionId: versionRef.id,
    draftQuestionCount: questions.length,
    settings,
    createdAt: now,
    updatedAt: now,
  });

  for (const q of questions) {
    await quizRef.collection("draftQuestions").doc(q.id).set({
      ...q,
      externalId: q.id,
    });
    await versionRef.collection("questions").doc(q.id).set(q);
  }

  await versionRef.set({
    questionCount: questions.length,
    orderedQuestionIds: questions.map((q) => q.id),
    contentHash: crypto
      .createHash("sha256")
      .update(JSON.stringify(questions))
      .digest("hex"),
    publishedAt: now,
    createdBy: adminUser.uid,
  });

  const demoToken = "demo_join_token_2026_123456";
  const tokenHash = crypto.createHash("sha256").update(demoToken).digest("hex");

  await runRef.set({
    quizId: quizRef.id,
    versionId: versionRef.id,
    state: "lobby",
    revision: 0,
    questionIndex: -1,
    questionCount: questions.length,
    activeRoundId: null,
    opensAt: null,
    closesAt: null,
    startedAt: null,
    endedAt: null,
    rosterLocked: false,
    enrolledCount: 0,
    settingsSnapshot: settings,
    leaderboardMode: "hidden",
    publicationRevision: 0,
    activeTokenHash: tokenHash,
    adminJoinUrl: `http://localhost:3000/join/${demoToken}`,
    createdBy: adminUser.uid,
    createdAt: now,
  });

  await db.collection("quizJoinTokens").doc(tokenHash).set({
    quizId: quizRef.id,
    runId: runRef.id,
    expiresAt: Timestamp.fromMillis(now.toMillis() + 24 * 60 * 60 * 1000),
    revokedAt: null,
    createdAt: now,
  });

  await db.collection("quizViews").doc(runRef.id).set({
    quizId: quizRef.id,
    title: "DIT Tech Quiz 2026",
    state: "lobby",
    revision: 0,
    questionIndex: -1,
    questionCount: questions.length,
    opensAt: null,
    closesAt: null,
    activeRoundId: null,
    leaderboardMode: "hidden",
    rankingMode: "average",
    showCorrectness: "after_end",
    teamNames: {
      "1": "Team Alpha",
      "2": "Team Beta",
      "3": "Team 3",
      "4": "Team 4",
      "5": "Team 5",
      "6": "Team 6",
      "7": "Team 7",
      "8": "Team 8",
      "9": "Team 9",
      "10": "Team 10",
    },
  });

  await db.collection("quizPublicBoards").doc(runRef.id).set({
    quizId: quizRef.id,
    title: "DIT Tech Quiz 2026",
    mode: "hidden",
    rankingMode: "average",
    publishedRevision: 0,
    updatedAt: now,
    individuals: [],
    teams: [],
  });

  console.log("✓ Seeded quiz, published version, and open lobby run");
  console.log(`   Admin UI: http://localhost:3000/admin/quiz/${quizRef.id}`);
  console.log(`   Join URL: http://localhost:3000/join/${demoToken}`);
}

seedQuiz().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
