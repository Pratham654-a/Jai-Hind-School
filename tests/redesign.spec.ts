import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const roles: { role: string; name: string; exclusive: string; excluded: string; planned?: string }[] = [
  { role: "student", name: "Welcome, Aarav!", exclusive: "AI tutor", excluded: "Classroom", planned: "Expanded examination planning" },
  { role: "teacher", name: "Welcome, Meera!", exclusive: "Classroom", excluded: "Study planner" },
  { role: "parent", name: "Welcome, Neha!", exclusive: "Family & PTM", excluded: "Classroom", planned: "Formal report cards" },
  { role: "admin", name: "Welcome, Anjali!", exclusive: "School directory", excluded: "Assignments" },
] as const;

test("redesigned role dashboards retain role access and responsive navigation", async ({ page }) => {
  const mobile = page.viewportSize()!.width < 760;
  for (const item of roles) {
    await page.goto(`/dashboard/${item.role}`);
    await expect(page.getByRole("heading", { name: item.name })).toBeVisible();
    await expect(page.getByText("Fictional demo", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /attendance/i })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "School workspace" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

    if (mobile) {
      await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
      const primary = page.getByRole("navigation", { name: "Primary navigation" });
      await page.getByRole("button", { name: "More" }).click();
      const more = page.getByRole("navigation", { name: "More navigation" });
      const primaryAccess = primary.getByRole("button", { name: item.exclusive, exact: true });
      if (await primaryAccess.count()) await expect(primaryAccess).toBeVisible();
      else await expect(more.getByRole("button", { name: item.exclusive, exact: true })).toBeVisible();
      await expect(more.getByRole("link", { name: /School messages & resources/ })).toHaveAttribute("href", "/demo/community");
      await expect(more.getByRole("link", { name: "About the developer" })).toHaveAttribute("href", "/about");
      await page.getByRole("button", { name: "More" }).click();
    } else {
      const sidebar = page.getByRole("navigation", { name: "Dashboard navigation" });
      await expect(sidebar).toBeVisible();
      await expect(sidebar.getByRole("button", { name: item.exclusive, exact: true })).toBeVisible();
      await expect(sidebar.getByRole("button", { name: item.excluded, exact: true })).toHaveCount(0);
      await expect(page.getByRole("complementary").getByRole("link", { name: "School messages", exact: true })).toHaveAttribute("href", "/demo/community");
    }

    if (item.planned) {
      await expect(page.getByText(item.planned, { exact: true })).toBeVisible();
      await expect(page.getByText("Planned", { exact: true }).first()).toBeVisible();
    }
    const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), item.role).toEqual([]);
  }
});

test("notification shortcut opens the role's existing notification center", async ({ page }) => {
  await page.goto("/dashboard/student");
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Aarav!" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "School life" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Notifications \(/ })).toHaveAttribute("aria-pressed", "true");
});

test("attendance overview shows an explicit empty state when no records exist", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("jai-hind:v1:b7-attendance", "[]"));
  await page.goto("/dashboard/student");
  await expect(page.getByRole("heading", { name: "Attendance summary" })).toBeVisible();
  await expect(page.getByText("No attendance records are available for this view yet.")).toBeVisible();
  await expect(page.getByText("100%", { exact: true })).toHaveCount(0);
});
