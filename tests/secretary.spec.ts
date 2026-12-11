import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { indiaDate } from "../lib/secretary-workspace";

test("secretary requires review and approval before a written homework and feedback round trip", async ({ page }) => {
  await page.goto("/demo/secretary");
  await page.getByLabel("Curriculum sample").selectOption({ index: 1 });
  await page.getByLabel("Teacher instructions", { exact: true }).fill("Create homework on linear equations. Include two questions. Deadline 18 December 2026.");
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByLabel("Deadline or event date")).toHaveValue("2026-12-18");
  await expect(page.getByLabel("Draft content")).toHaveValue(/Solve 3x − 2 = 13/);
  await expect(page.getByLabel("Draft content")).toHaveValue(/Worked example/);
  await page.getByLabel("Draft title").fill("Linear equations practice");
  await page.getByLabel("Deadline or event date").fill(indiaDate());
  await expect(page.getByText("Review a deadline conflict on this date")).toBeVisible();
  await page.getByRole("button", { name: /Use suggested date/ }).click();
  const suggestedDate = await page.getByLabel("Deadline or event date").inputValue();
  await page.getByRole("button", { name: "Save for review" }).click();
  await page.getByLabel("Fictional role").selectOption("student");
  await expect(page.getByRole("heading", { name: "Linear equations practice" })).toHaveCount(0);
  await page.getByLabel("Fictional role").selectOption("teacher");
  await page.getByRole("button", { name: "Approve action" }).click();
  await page.getByLabel("Fictional role").selectOption("student");
  await page.getByLabel("Your homework response").fill("I compared the fractions by using the same denominator.");
  await page.getByRole("button", { name: "Submit written homework" }).click();
  const assignment = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Linear equations practice" }) });
  await expect(assignment).toContainText(suggestedDate);
  await expect(assignment.getByRole("heading", { name: "Learning goal" })).toBeVisible();
  await expect(assignment).not.toContainText("## Learning goal");
  await expect(page.getByText("Mira Demo · " + indiaDate())).toBeVisible();
  await page.getByLabel("Fictional role").selectOption("teacher");
  await page.getByText("Mira Demo · " + indiaDate()).click();
  await page.getByRole("button", { name: "Draft feedback" }).click();
  await page.getByLabel("Draft content").fill("Good reasoning. Show the final comparison.");
  await page.getByLabel("Grade out of 100 (optional)").fill("85");
  await page.getByRole("button", { name: "Save for review" }).click();
  await page.getByRole("button", { name: "Approve action" }).click();
  await page.getByLabel("Fictional role").selectOption("parent");
  const feedback = page.getByText("Good reasoning. Show the final comparison. · 85/100");
  if (!await feedback.isVisible()) await page.getByText("Mira Demo · " + indiaDate()).click();
  await expect(feedback).toBeVisible();
});

test("public branding and SEO expose only public routes to crawlers", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Jai Hind Learning – Built by Pratham Patil");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://jai-hind-learning.vercel.app");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Jai Hind Learning – Built by Pratham Patil");
  await expect(page.getByText("Built by Pratham Patil", { exact: false }).first()).toBeVisible();
  const structuredData = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(structuredData.creator).toEqual({ "@type": "Person", name: "Pratham Patil" });

  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "About the developer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A student-led educational initiative" })).toBeVisible();
  await expect(page.locator(".about-card p").filter({ hasText: /Jai Hind Learning is a student-led educational initiative/i })).toBeVisible();
  await expect(page.getByText(/not presented as endorsed or approved/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /school");
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toContain("Disallow: /sign-in");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("https://jai-hind-learning.vercel.app/about");
  expect(sitemap).not.toMatch(/\/(?:school|api)\b/);
  const api = await request.get("/api/secretary");
  expect(api.headers()["x-robots-tag"]).toContain("noindex");
  const school = await request.get("/school", { maxRedirects: 0 });
  expect(school.headers()["x-robots-tag"]).toContain("noindex");
  await page.goto("/sign-in");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("secretary supports text fallback, translations, curriculum lesson plans and rejection", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", { value: undefined });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined });
  });
  await page.goto("/demo/secretary");
  await page.getByRole("button", { name: "Dictate instructions" }).click();
  await expect(page.getByRole("status")).toContainText("Speech recognition is unavailable");
  await page.getByLabel("Interface and dictation language").selectOption("mr");
  await page.getByLabel("अभ्यासक्रम नमुना").selectOption({ index: 1 });
  await page.getByLabel("शिक्षक सूचना", { exact: true }).fill("पाठ नियोजन तयार करा");
  await page.getByRole("button", { name: "मसुदा तयार करा" }).click();
  await expect(page.getByLabel("मसुद्याचा मजकूर")).toHaveValue(/उद्दिष्ट/);
  await page.getByRole("button", { name: "तपासणीसाठी जतन करा" }).click();
  await page.getByRole("button", { name: "मसुदा नाकारा" }).click();
  await expect(page.getByText("पाठ नियोजन · नाकारले", { exact: true })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("secretary API rejects signed-out and cross-site action requests", async ({ request }) => {
  const denied = await request.post("/api/secretary", { data: { operation: "approve" } });
  expect(denied.status()).toBe(401);
  const crossSite = await request.post("/api/secretary", { headers: { Origin: "https://other-school.example" }, data: { operation: "generate" } });
  expect(crossSite.status()).toBe(403);
});

test("parent progress summary waits for teacher approval", async ({ page }) => {
  await page.goto("/demo/secretary");
  await page.getByLabel("Action type").selectOption("parent");
  await page.getByLabel("Learner").selectOption("learner-demo");
  await page.getByLabel("Reporting period").selectOption("monthly");
  await page.getByRole("button", { name: "Use academic evidence" }).click();
  await expect(page.getByLabel("Draft content")).toHaveValue(/No homework due in this period/);
  await expect(page.getByLabel("Draft content")).toHaveValue(/1\/3 answers correct/);
  await expect(page.getByLabel("Draft content")).toHaveValue(/No written grades recorded/);
  await page.getByRole("button", { name: "Save for review" }).click();
  await page.getByLabel("Fictional role").selectOption("parent");
  await expect(page.getByText("Your linked learner has no approved summaries yet.")).toBeVisible();
  await page.getByLabel("Fictional role").selectOption("teacher");
  await page.getByRole("button", { name: "Approve action" }).click();
  await page.getByLabel("Fictional role").selectOption("parent");
  await expect(page.getByRole("heading", { name: "Homework completion" })).toBeVisible();
  await expect(page.getByText("No homework due in this period.")).toBeVisible();
  await expect(page.getByText("1/3 answers correct.")).toBeVisible();
});

test("school assignment Markdown is rendered as text and cannot inject HTML", async ({ page }) => {
  await page.goto("/dashboard/teacher?view=assignments");
  await page.getByLabel("Assignment title").fill("Safe Markdown lesson");
  await page.getByLabel("Due date").fill("2030-01-15");
  await page.getByLabel("Instructions").fill("## Steps\n- Use **careful** reasoning.\n<img src=x onerror=\"window.__markdownInjected=true\">");
  await page.getByRole("button", { name: "Publish assignment" }).click();
  await page.goto("/dashboard/student?view=assignments");
  const assignment = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Safe Markdown lesson" }) });
  await expect(assignment.getByRole("heading", { name: "Steps" })).toBeVisible();
  await expect(assignment.getByText("careful", { exact: true })).toBeVisible();
  await expect(assignment.locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { __markdownInjected?: boolean }).__markdownInjected ?? false)).toBe(false);
  await expect(assignment).toContainText("<img src=x");
});
