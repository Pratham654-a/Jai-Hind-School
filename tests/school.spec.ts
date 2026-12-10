import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("teacher creates a graded assignment, student submits it, parent sees the result", async ({ page }) => {
  await page.goto("/dashboard/teacher");
  await page.getByRole("button", { name: "Assignments", exact: true }).click();
  await page.getByLabel("Assignment title").fill("Balance equations");
  await page.getByLabel("Due date").fill("2030-01-15");
  await page.getByLabel("Instructions").fill("Solve for x.");
  await page.getByLabel("Include a graded quiz").check();
  await page.getByLabel("Quiz question").fill("Solve x + 2 = 7.");
  await page.getByRole("textbox", { name: "Option 1", exact: true }).fill("5");
  await page.getByRole("textbox", { name: "Option 2", exact: true }).fill("9");
  await page.getByRole("textbox", { name: "Option 3", exact: true }).fill("2");
  await page.getByRole("button", { name: "Publish assignment" }).click();
  await expect(page.getByRole("heading", { name: "Balance equations" })).toBeVisible();
  await page.goto("/dashboard/student?view=assignments");
  await page.getByRole("radio", { name: "5", exact: true }).check();
  await page.getByRole("button", { name: "Submit quiz" }).click();
  await expect(page.getByText("Quiz result: Correct")).toBeVisible();
  await page.goto("/dashboard/parent?view=assignments");
  await expect(page.getByText("Quiz result: Correct")).toBeVisible();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
});

test("adaptive practice, tutor privacy, history and theme survive navigation", async ({ page }) => {
  await page.goto("/dashboard/student");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByRole("button", { name: "Open lesson" }).click();
  await page.getByRole("radio", { name: "3", exact: true }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await page.getByRole("button", { name: "Progress", exact: true }).click();
  await page.getByRole("button", { name: "Start targeted practice" }).click();
  await expect(page.getByText("Solve 4x + 1 = 17.")).toBeVisible();
  await page.getByRole("button", { name: "AI tutor", exact: true }).click();
  await page.getByRole("button", { name: "Explain step by step" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText(/Identify the rule/)).toBeVisible();
  await page.getByLabel("Your question").fill("Does student@example.test count?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Message hidden for privacy and safety")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("student@example.test");
  await page.getByRole("button", { name: "Appearance: Dark" }).click();
  await page.goto("/dashboard/student?view=tutor");
  await page.getByLabel("Chapter topic").selectOption("1");
  await expect(page.getByText(/Identify the rule/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Appearance: Light" })).toBeVisible();
  await page.getByRole("button", { name: "Clear conversation" }).click();
  await expect(page.getByText(/Identify the rule/)).toHaveCount(0);
});

test("administrator directory and school updates persist and reach other roles", async ({ page }) => {
  await page.goto("/dashboard/admin?view=directory");
  await page.getByLabel("Fictional name").fill("Kavya Joshi");
  await page.getByLabel("Assigned class").selectOption("8");
  await page.getByRole("button", { name: "Add fictional profile" }).click();
  await expect(page.getByText("Kavya Joshi")).toBeVisible();
  await page.getByLabel("Class 12", { exact: true }).uncheck();
  await page.getByRole("button", { name: "School life", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Robotics club");
  await page.getByLabel("Details").fill("Bring a notebook to the library.");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("button", { name: "Academic calendar", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Club showcase");
  await page.getByLabel("Event date").fill("2030-01-18");
  await page.getByLabel("Details").fill("Fictional event.");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("January 2030")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Club showcase" })).toBeVisible();
  await page.goto("/dashboard/teacher?view=classroom");
  await expect(page.getByText("Kavya Joshi")).toBeVisible();
  await page.goto("/dashboard/student?view=school");
  await expect(page.getByRole("heading", { name: "Robotics club" })).toBeVisible();
  await page.getByRole("button", { name: /Notifications \(/ }).click();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications (0)" })).toBeVisible();
  await page.getByRole("button", { name: "Timetable" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await page.goto("/dashboard/admin?view=directory");
  await expect(page.getByLabel("Class 12", { exact: true })).not.toBeChecked();
});

test("dark workspaces pass automated accessibility scans", async ({ page }) => {
  await page.goto("/dashboard/admin?view=directory");
  await page.getByRole("button", { name: "Appearance: Dark" }).click();
  for (const route of ["/", "/demo", "/dashboard/admin?view=directory", "/dashboard/teacher?view=assignments", "/dashboard/student?view=tutor"]) {
    await page.goto(route);
    await expect(page.getByRole("button", { name: "Appearance: Light" })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), route).toEqual([]);
  }
});

test("teacher can inspect a fictional student's accuracy and weak topic report", async ({ page }) => {
  await page.goto("/dashboard/teacher?view=progress");
  await page.getByLabel("Learner").selectOption("sana");
  await expect(page.getByRole("heading", { name: "Learner performance · Sana Shaikh" })).toBeVisible();
  await expect(page.getByText("1/1 correct · 100%")).toBeVisible();
  await page.getByRole("button", { name: "Preview targeted practice" }).click();
  await expect(page.getByText("Solve 4x + 1 = 17.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark lesson as read" })).toHaveCount(0);
});
