import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("student completes a quiz and a study goal, parent and teacher can review them", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Learn at your own pace." })).toBeVisible();
  await expect.poll(() => page.locator(".hero-art img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByRole("link", { name: "Explore demo" }).click();
  await page.getByRole("link", { name: "Continue as student" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Aarav!" })).toBeVisible();
  await page.getByRole("button", { name: "Open lesson" }).click();
  await expect(page.getByRole("heading", { name: "Linear equations" })).toBeVisible();
  await page.getByRole("button", { name: "Mark lesson as read" }).click();
  await page.getByRole("radio", { name: "3", exact: true }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Keep practicing." })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("radio", { name: "5", exact: true }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
  await page.getByRole("button", { name: "Study planner" }).click();
  await page.getByLabel("Study goal", { exact: true }).fill("Review algebra");
  await page.getByLabel("Study date").fill("2026-12-15");
  await page.getByRole("button", { name: "Add goal" }).click();
  await page.getByRole("checkbox", { name: "Complete Review algebra" }).check();
  await page.getByRole("link", { name: "Switch demo profile" }).click();
  await page.getByRole("link", { name: "Continue as parent" }).click();
  await expect(page.getByText("1 of 1 completed.")).toBeVisible();
  await page.getByRole("button", { name: "Progress" }).click();
  await expect(page.getByText("Read · 2 attempts · Mastered")).toBeVisible();
  await page.getByRole("link", { name: "Switch demo profile" }).click();
  await page.getByRole("link", { name: "Continue as teacher" }).click();
  await expect(page.getByRole("heading", { name: "Class 8 demo roster" })).toBeVisible();
  await page.getByRole("button", { name: "Preview lessons" }).click();
  await expect(page.getByText("Quiz preview")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark lesson as read" })).toHaveCount(0);
});

test("class and subject selection, locale persistence and built-in tutor", async ({ page, request }) => {
  await page.goto("/");
  await page.getByLabel("Interface language").selectOption("mr");
  await expect(page.getByRole("link", { name: "डेमो लॉगिन" })).toBeVisible();
  await page.getByRole("link", { name: "Class 12", exact: true }).click();
  await expect(page.getByRole("heading", { name: "An introduction to derivatives" })).toBeVisible();
  await page.getByLabel("Interface language").selectOption("hi");
  await expect(page.getByRole("button", { name: "एआई शिक्षक" })).toBeVisible();
  await page.getByRole("button", { name: "Science" }).click();
  await expect(page.getByRole("heading", { name: "Energy transfers" })).toBeVisible();
  await page.getByRole("button", { name: "एआई शिक्षक" }).click();
  await page.getByLabel("Your question").fill("Give me an example");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Tutor · built-in demo")).toBeVisible();
  await expect(page.getByText(/A falling ball converts/)).toBeVisible();
  expect((await request.post("/api/tutor", { data: { question: "" } })).status()).toBe(400);
  expect((await request.get("/dashboard/invalid")).status()).toBe(404);
});

test("landing, demo picker and sample lesson pass automated accessibility checks", async ({ page }) => {
  for (const route of ["/", "/demo", "/dashboard/student?view=subjects"]) {
    await page.goto(route);
    await expect(page.getByRole("main")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations, route).toEqual([]);
  }
});
