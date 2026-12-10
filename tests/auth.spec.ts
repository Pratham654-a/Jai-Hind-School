import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("school routes require authentication and demo remains available without credentials", async ({ page, request }) => {
  await page.goto("/school");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "School sign-in" })).toBeVisible();
  await expect(page.getByText("School sign-in is unavailable", { exact: false })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  const blocked = await request.post("/api/tutor", { data: { grade: 8, subject: "Mathematics", question: "Explain the topic", live: true } });
  expect(blocked.status()).toBe(503);
  const crossSite = await request.post("/api/tutor", {
    headers: { "Sec-Fetch-Site": "cross-site" },
    data: { grade: 8, subject: "Mathematics", question: "Explain the topic", live: true },
  });
  expect(crossSite.status()).toBe(403);
  const oversized = await request.post("/api/tutor", { data: JSON.stringify({ padding: "a".repeat(33000) }) });
  expect(oversized.status()).toBe(400);
  await page.getByRole("link", { name: "Explore fictional demo" }).click();
  await expect(page.getByRole("heading", { name: "Choose a demo profile" })).toBeVisible();
});
