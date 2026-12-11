import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("attendance, leave approval, and digital ID verification work across roles", async ({ page }) => {
  await page.goto("/dashboard/teacher");
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  await page.getByLabel("Attendance date").fill("2026-12-11");
  await page.getByLabel("Attendance status for Aarav Patil").selectOption("absent");
  await page.getByLabel("Attendance note for Aarav Patil").fill("Reported absent");
  await page.getByRole("button", { name: "Save attendance" }).click();
  await expect(page.getByText(/Saved attendance for/)).toBeVisible();

  // Correcting an entry on the same date requires a correction reason and records audit history
  await page.getByLabel("Attendance status for Aarav Patil").selectOption("late");
  await page.getByLabel(/Correction reason/).fill("Verified late bus slip");
  await page.getByRole("button", { name: "Save attendance" }).click();
  await expect(page.getByText("Aarav Patil: absent → late")).toBeVisible();

  await page.goto("/dashboard/student?view=leave");
  await page.getByLabel("Reason for leave").fill("Family travel to Nashik");
  await page.getByRole("button", { name: "Submit leave application" }).click();
  await expect(page.getByText("Family travel to Nashik")).toBeVisible();

  await page.goto("/dashboard/teacher?view=leave");
  const leaveRow = page.getByRole("listitem").filter({ hasText: "Family travel to Nashik" });
  await leaveRow.getByRole("button", { name: "Approve" }).click();
  await expect(leaveRow.getByText("approved", { exact: true })).toBeVisible();

  await page.getByLabel("Verify student QR / token").fill("jhl_demo_8a01_9f4c2b");
  await page.getByRole("button", { name: "Verify identity" }).click();
  await expect(page.getByText(/Verified:.*Aarav Patil/)).toBeVisible();
});

test("parent family switcher, emergency contacts, and PTM scheduler enforce isolation", async ({ page }) => {
  await page.goto("/dashboard/parent?view=family");
  await page.getByRole("button", { name: /Ananya Patil/ }).click();
  await expect(page.getByText("Ananya Patil attendance")).toBeVisible();

  await page.getByLabel("Contact name").fill("Rajesh Patil");
  await page.getByLabel("Relationship").fill("Father");
  await page.getByLabel("Phone").fill("+91 98000 00303");
  await page.getByRole("button", { name: "Add emergency contact" }).click();
  await expect(page.getByText("Rajesh Patil (Father)")).toBeVisible();

  await page.getByLabel("Teacher availability slot").selectOption({ index: 2 });
  await page.getByLabel(/Discussion topic for Ananya Patil/).fill("Physics lab preparation");
  await page.getByRole("button", { name: "Request appointment" }).click();
  await expect(page.getByRole("heading", { name: "Physics lab preparation" })).toBeVisible();

  // Teacher adds a staff-only private note; parent must not see it
  await page.goto("/dashboard/teacher?view=family");
  const apptCard = page.getByRole("listitem").filter({ hasText: "Physics lab preparation" });
  await apptCard.getByLabel("Private meeting notes").fill("Staff-only readiness note");
  await apptCard.getByLabel("Note visibility").selectOption("teacher_only");
  await apptCard.getByRole("button", { name: "Save private note" }).click();
  await expect(apptCard.getByText("Private meeting notes (Staff only): Staff-only readiness note")).toBeVisible();

  await page.goto("/dashboard/parent?view=family");
  await page.getByRole("button", { name: /Ananya Patil/ }).click();
  await expect(page.getByText("Staff-only readiness note")).toHaveCount(0);
});

test("student anonymous safeguarding feedback, admin operations, and accessibility checks", async ({ page }) => {
  await page.goto("/dashboard/student?view=feedback");
  await page.getByLabel("Feedback details").fill("Broken latch in science laboratory.");
  await page.getByLabel(/Submit anonymously/).check();
  await page.getByLabel(/Urgent safeguarding/).check();
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await expect(page.getByText("Safeguarding report escalated privately")).toBeVisible();

  await page.goto("/dashboard/admin?view=feedback");
  const fbItem = page.getByRole("listitem").filter({ hasText: "Broken latch in science laboratory." });
  await expect(fbItem.getByText(/Anonymous student/)).toBeVisible();
  await fbItem.getByLabel("Review status").selectOption("resolved");
  await fbItem.getByLabel("Administrator note").fill("Latch replaced.");
  await fbItem.getByRole("button", { name: "Update feedback status" }).click();
  await expect(fbItem.getByText("Administrator response: Latch replaced.")).toBeVisible();

  await page.goto("/dashboard/admin?view=adminOps");
  await page.getByLabel("Minimum required (%)").fill("80");
  await page.getByLabel("Warning alert (%)").fill("85");
  await page.getByRole("button", { name: "Save threshold settings" }).click();
  await expect(page.getByText("Attendance thresholds updated.")).toBeVisible();
  await page.getByRole("combobox", { name: "Class", exact: true }).selectOption("12");
  await page.getByLabel("Division", { exact: true }).fill("Z");
  await page.getByRole("button", { name: "Save class division" }).click();
  const noAttendance = page.getByRole("region", { name: "Attendance percentage by class division" })
    .getByText("Class 12-Z", { exact: true }).locator("..").locator("..");
  await expect(noAttendance).toContainText("No attendance records (0 records)");
  await expect(noAttendance.locator("svg")).toHaveAttribute("aria-label", "Class 12-Z No attendance records");

  for (const route of [
    "/dashboard/student?view=attendance",
    "/dashboard/student?view=leave",
    "/dashboard/parent?view=family",
    "/dashboard/admin?view=adminOps",
  ]) {
    await page.goto(route);
    const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), route).toEqual([]);
  }
});
