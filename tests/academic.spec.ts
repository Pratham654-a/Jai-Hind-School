import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function enroll(page: Page, grade: string, stream: string, name: string) {
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Save enrollment" }) });
  await form.getByRole("combobox", { name: "Class", exact: true }).selectOption(grade);
  await form.getByRole("combobox", { name: "Stream", exact: true }).selectOption(stream);
  await form.getByRole("combobox", { name: "Subject combination", exact: true }).selectOption({ label: name });
  await form.getByRole("button", { name: "Save enrollment" }).click();
  await expect(page.getByText(`Enrolled in Class ${grade} · ${stream} · ${name}`, { exact: false })).toBeVisible();
}

test("student enrollment scopes chapters, bookmarks, weak topics, tutor and parent visibility", async ({ page }) => {
  await page.goto("/dashboard/student?view=curriculum");
  await enroll(page, "12", "Science", "PCB");
  const subject = page.getByRole("combobox", { name: "Filter by subject" });
  await expect(subject.getByRole("option", { name: "Mathematics", exact: true })).toHaveCount(0);
  await expect(subject.getByRole("option", { name: "Biology", exact: true })).toHaveCount(1);
  await page.getByRole("textbox", { name: "Search curriculum" }).fill("population");
  await expect(page.getByRole("heading", { name: "Estimating population from a sample", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Bookmark lesson" }).click();
  await page.getByRole("checkbox", { name: "Bookmarks", exact: true }).check();
  await expect(page.getByRole("button", { name: "Remove bookmark" })).toBeVisible();
  await page.getByRole("radio", { name: "22", exact: true }).check();
  await page.getByRole("button", { name: "Check curriculum answer" }).click();
  await expect(page.getByText("Keep practicing.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review Key concept" })).toBeVisible();
  await page.getByRole("button", { name: "Chapter tutor", exact: true }).click();
  await page.getByRole("textbox", { name: "Your question" }).fill("Explain the example");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("log").getByText(/Class 12 · Science · Estimating population from a sample · Key concept/)).toBeVisible();
  await page.goto("/dashboard/parent?view=curriculum");
  await expect(page.getByText("0 correct of 1 attempts")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Enrolled subject performance" })).toBeVisible();
});

test("administrator enables an Arts combination and teacher publishes only to an assigned subject", async ({ page }) => {
  await page.goto("/dashboard/admin?view=curriculum");
  await page.getByLabel("Combination name").fill("Humanities elective");
  await page.getByRole("combobox", { name: "Offering stream" }).selectOption("Arts");
  await page.getByRole("checkbox", { name: "Geography", exact: true }).check();
  await page.getByRole("checkbox", { name: "Psychology", exact: true }).check();
  await page.getByRole("button", { name: "Save combination" }).click();
  await expect(page.getByText("Subject combination saved.")).toBeVisible();
  await page.getByRole("combobox", { name: "Teaching combination" }).selectOption({ label: "2026–27 · Class 11 · Humanities elective" });
  await page.getByRole("group", { name: "Assigned teaching subjects" }).getByRole("checkbox", { name: "Geography" }).check();
  await page.goto("/dashboard/teacher?view=assignments");
  await page.getByRole("combobox", { name: "Assignment audience" }).selectOption({ label: "2026–27 · Class 11 · Humanities elective" });
  const subject = page.getByRole("combobox", { name: "Subject", exact: true });
  await expect(subject.getByRole("option")).toHaveText(["Geography"]);
  await page.getByLabel("Assignment title").fill("Compare land use");
  await page.getByLabel("Due date").fill("2030-01-15");
  await page.getByLabel("Instructions").fill("Use one example of a human factor.");
  await page.getByRole("button", { name: "Publish assignment" }).click();
  await expect(page.getByRole("heading", { name: "Compare land use" })).toBeVisible();
  await page.goto("/dashboard/student?view=curriculum");
  await enroll(page, "11", "Arts", "Humanities elective");
  await page.getByRole("button", { name: "Assignments", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Compare land use" })).toBeVisible();
  await page.getByRole("button", { name: "Mark assignment complete" }).click();
  await page.goto("/dashboard/parent?view=assignments");
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
});

test("SSC and HSC mini mocks report results and enrollment passes accessibility scans", async ({ page }) => {
  await page.goto("/dashboard/student?view=curriculum");
  await enroll(page, "10", "General", "General curriculum");
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  await page.getByRole("button", { name: /SSC · Board exam/ }).click();
  const exam = page.getByRole("heading", { name: "SSC original mini mock examination" }).locator("..");
  for (const question of await exam.locator("fieldset").all()) await question.getByRole("radio").first().check();
  await exam.getByRole("button", { name: "Submit mock" }).click();
  await expect(exam.getByText(/Mock score: \d\/6/)).toBeVisible();
  await expect(exam.getByText(/Completed mocks: 1/)).toBeVisible();
  await enroll(page, "12", "Commerce", "Commerce · Mathematics");
  await page.getByRole("button", { name: /HSC · Board exam/ }).click();
  await expect(page.getByRole("heading", { name: "HSC original mini mock examination" })).toBeVisible();
});
