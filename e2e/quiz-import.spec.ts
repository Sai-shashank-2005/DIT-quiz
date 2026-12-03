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

test.describe("Quiz XLSX Import", () => {
  test("admin creates quiz, previews sample-quiz.xlsx, commits, and publishes version", async ({
    page,
  }) => {
    await adminLogin(page);
    await page.click("text=+ New Quiz");
    await page.waitForURL(/\/admin\/quiz\/new/, { timeout: 10000 });

    await page.fill("#title", "Playwright Import Quiz");
    await page.click('button:has-text("Create Quiz Draft")');
    await page.waitForURL(/\/admin\/quiz\/(?!new)/, { timeout: 10000 });

    await page.click('button:has-text("Import .xlsx")');
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(SAMPLE_XLSX);

    await expect(page.locator("text=2 ready")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=What does CPU stand for?")).toBeVisible();

    await page.click('button:has-text("Commit")');
    await expect(page.locator("text=Draft Questions (2)")).toBeVisible({
      timeout: 10000,
    });

    await page.click('button:has-text("Publish Version")');
    await expect(page.locator("text=1 published version(s)")).toBeVisible({
      timeout: 10000,
    });
  });
});
