import fs from "node:fs";
import path from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const rules = fs.readFileSync(
    path.resolve(process.cwd(), "firestore.rules"),
    "utf8",
  );
  testEnv = await initializeTestEnvironment({
    projectId: "demo-project",
    firestore: {
      rules,
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe("Firestore deny-by-default quiz security rules", () => {
  it("denies all client reads and writes to private quiz bank, tokens, and answers", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "quizzes/q1"), { title: "Private" });
      await setDoc(doc(db, "quizzes/q1/versions/v1/questions/qu1"), {
        correctOptionId: "A",
      });
      await setDoc(doc(db, "quizJoinTokens/hash1"), { quizId: "q1", runId: "r1" });
      await setDoc(doc(db, "quizzes/q1/runs/r1/rounds/rd1/answers/stu1"), {
        selectedOptionId: "A",
        isCorrect: true,
      });
    });

    const student = testEnv.authenticatedContext("stu1").firestore();
    const anon = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(student, "quizzes/q1")));
    await assertFails(getDoc(doc(student, "quizzes/q1/versions/v1/questions/qu1")));
    await assertFails(getDoc(doc(student, "quizJoinTokens/hash1")));
    await assertFails(
      getDoc(doc(student, "quizzes/q1/runs/r1/rounds/rd1/answers/stu1")),
    );
    await assertFails(
      setDoc(doc(student, "quizzes/q1/runs/r1/rounds/rd1/answers/stu1"), {
        awardedPoints: 999,
      }),
    );
    await assertFails(getDoc(doc(anon, "quizzes/q1")));
  });

  it("allows enrolled active student to read quizViews and current question ONLY when open", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "quizzes/q1/runs/r1/students/stu1"), {
        status: "active",
        teamNumber: 1,
      });
      await setDoc(doc(db, "quizViews/r1"), {
        quizId: "q1",
        state: "question_closed",
      });
      await setDoc(doc(db, "quizViews/r1/current/question"), {
        prompt: "Question?",
      });
    });

    const enrolled = testEnv.authenticatedContext("stu1").firestore();
    const outsider = testEnv.authenticatedContext("stu2").firestore();

    await assertSucceeds(getDoc(doc(enrolled, "quizViews/r1")));
    await assertFails(getDoc(doc(outsider, "quizViews/r1")));
    await assertFails(getDoc(doc(enrolled, "quizViews/r1/current/question")));

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "quizViews/r1"), {
        quizId: "q1",
        state: "question_open",
      });
    });

    await assertSucceeds(getDoc(doc(enrolled, "quizViews/r1/current/question")));
    await assertFails(getDoc(doc(outsider, "quizViews/r1/current/question")));
  });

  it("denies quizPublicBoards reads when hidden and allows when live or final", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "quizPublicBoards/r1"), {
        mode: "hidden",
        individuals: [],
        teams: [],
      });
    });

    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, "quizPublicBoards/r1")));

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "quizPublicBoards/r1"), {
        mode: "live",
        individuals: [],
        teams: [],
      });
    });

    await assertSucceeds(getDoc(doc(anon, "quizPublicBoards/r1")));
    await assertFails(
      setDoc(doc(anon, "quizPublicBoards/r1"), { mode: "final" }),
    );
  });
});
