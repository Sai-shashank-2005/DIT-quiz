import { test, expect } from "@playwright/test";
import path from "node:path";

const SAMPLE_XLSX = path.resolve(__dirname, "fixtures/sample-quiz.xlsx");

async function adminLogin(page: import("@playwright/test").Page) {
  await page.goto("/admin/login");
  await page.fill("#email", "admin@quiz.app");
  await page.fill("#password", "password123");
  await page.click('button:has-text("Sign In")');
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 10000 });
}

test.describe("Live Synchronized Quiz Flow", () => {
  test("two students join teams via QR link, answer synchronized question, and see live/final boards", async ({
    browser,
  }) => {
    const adminContext = await browser.newContext();
    const student1Context = await browser.newContext();
    const student2Context = await browser.newContext();

    const adminPage = await adminContext.newPage();
    const s1Page = await student1Context.newPage();
    const s2Page = await student2Context.newPage();

    try {
      await adminLogin(adminPage);
      await adminPage.click("text=+ New Quiz");
      await adminPage.waitForURL(/\/admin\/quiz\/new/);
      await adminPage.fill("#title", "Live Multi-Team Quiz");
      await adminPage.click('button:has-text("Create Quiz Draft")');
      await adminPage.waitForURL(/\/admin\/quiz\/(?!new)/);

      await adminPage.click('button:has-text("Import .xlsx")');
      await adminPage.locator('input[type="file"]').setInputFiles(SAMPLE_XLSX);
      await expect(adminPage.locator("text=2 ready")).toBeVisible({
        timeout: 10000,
      });
      await adminPage.click('button:has-text("Commit")');
      await expect(adminPage.locator("text=Draft Questions (2)")).toBeVisible({
        timeout: 10000,
      });

      await adminPage.click('button:has-text("Publish Version")');
      await expect(
        adminPage.locator("text=1 published version(s)"),
      ).toBeVisible({ timeout: 10000 });

      await adminPage.click('button:has-text("Open Live Lobby")');
      await adminPage.waitForURL(/\/admin\/quiz\/.*\/run\//, { timeout: 10000 });

      const runUrl = adminPage.url();
      await adminPage.click('a:has-text("QR Code")');
      await adminPage.waitForURL(/\/admin\/quiz\/.*\/qr/, { timeout: 10000 });

      const joinHref = await adminPage
        .locator('a:has-text("Open Student Join Page")')
        .getAttribute("href");
      expect(joinHref).toBeTruthy();

      // Both students join via QR URL into different teams
      for (const [page, name, team] of [
        [s1Page, "Alice", "1"],
        [s2Page, "Bob", "2"],
      ] as const) {
        await page.goto(joinHref!);
        await page.fill("#displayName", name);
        await page.selectOption("#teamNumber", team);
        await page.click('button:has-text("Continue to Quiz")');
        await page.click('button:has-text("I Understand — Join Lobby")');
        await page.waitForURL(/\/play\//, { timeout: 10000 });
        await expect(page.locator("text=Waiting Lobby")).toBeVisible();
      }

      // Host starts quiz
      await adminPage.goto(runUrl);
      await expect(adminPage.locator("text=2 active student(s)")).toBeVisible({
        timeout: 10000,
      });
      await adminPage.click('button:has-text("Start Quiz & Open Q1")');

      // Both students see Question 1 synchronously
      for (const page of [s1Page, s2Page]) {
        await expect(
          page.locator("text=What does CPU stand for?"),
        ).toBeVisible({ timeout: 10000 });
      }

      // Student 1 answers A (correct); Student 2 answers B (wrong)
      await s1Page.click('button[role="radio"]:has-text("Central Processing Unit")');
      await s1Page.click('button:has-text("Lock In Option A")');
      await expect(s1Page.locator("text=Answer Submitted: Option A")).toBeVisible({
        timeout: 10000,
      });

      await s2Page.click('button[role="radio"]:has-text("Computer Personal Unit")');
      await s2Page.click('button:has-text("Lock In Option B")');
      await expect(s2Page.locator("text=Answer Submitted: Option B")).toBeVisible({
        timeout: 10000,
      });

      // Host closes question, enables live board, and ends quiz
      await adminPage.click('button:has-text("Close Question Now")');
      await adminPage.click('button:has-text("Show Live Rankings")');
      await adminPage.click('button:has-text("End Quiz")');
      await adminPage.click('button:has-text("Reveal Final Board")');

      await expect(s1Page.locator("text=Quiz Completed")).toBeVisible({
        timeout: 10000,
      });
      await s1Page.click('button:has-text("View My Results")');
      await expect(s1Page.locator("text=100")).toBeVisible({ timeout: 10000 });
    } finally {
      await adminContext.close();
      await student1Context.close();
      await student2Context.close();
    }
  });
});
