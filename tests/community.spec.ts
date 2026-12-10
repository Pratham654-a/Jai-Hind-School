import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("division and stream demo keeps anonymous identities inside moderator view", async ({ page }) => {
  await page.goto("/demo/community");
  const roster = page.getByLabel("Fictional community profile");
  const channels = page.getByRole("navigation", { name: "Academic channels" });
  await expect(channels.getByRole("button", { name: /Division A/ })).toBeVisible();
  await expect(channels.getByRole("button", { name: /Division B/ })).toHaveCount(0);
  await channels.getByRole("button", { name: /Science community/ }).click();
  await expect(page.getByText("Anonymous learner", { exact: true })).toBeVisible();
  await page.getByLabel("Message", { exact: true }).fill("Email learner@example.test");
  await page.getByRole("button", { name: "Post question" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Remove contact information" })).toBeVisible();
  await page.locator("article").filter({ hasText: "Why does random quadrat" }).getByRole("button", { name: "Report", exact: true }).click();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent to authorized moderators.")).toBeVisible();
  await roster.selectOption("dev");
  await expect(channels.getByRole("button", { name: /Division B/ })).toBeVisible();
  await expect(channels.getByRole("button", { name: /Division A/ })).toHaveCount(0);
  await channels.getByRole("button", { name: /Science community/ }).click();
  await expect(page.getByText("Anonymous learner", { exact: true })).toBeVisible();
  await roster.selectOption("teacher");
  await channels.getByRole("button", { name: /Science community/ }).click();
  await expect(page.getByText("Dev More · Anonymous to classmates", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hide reported post" }).click();
  await page.getByRole("button", { name: "Resolve report" }).click();
  await page.getByRole("button", { name: "Limit posting to staff" }).click();
  await roster.selectOption("asha");
  await channels.getByRole("button", { name: /Science community/ }).click();
  await expect(page.getByText("Staff posting only.")).toBeVisible();
  await expect(page.getByText("Why does random quadrat placement reduce sampling bias?")).toHaveCount(0);
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(scan.violations).toEqual([]);
});

test("teacher reviews secretary dates and publishes a PDF within the assigned channel", async ({ page }) => {
  await page.goto("/demo/community");
  const roster = page.getByLabel("Fictional community profile");
  const channels = page.getByRole("navigation", { name: "Academic channels" });
  await roster.selectOption("teacher");
  await channels.getByRole("button", { name: /Science community/ }).click();
  await page.getByLabel("Announcement draft").fill("Biology practical on 2030-01-16");
  await page.getByRole("button", { name: "Extract proposed dates" }).click();
  await expect(page.getByLabel("Review date")).toHaveValue("2030-01-16");
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByText("Reviewed calendar item published.")).toBeVisible();
  await page.getByLabel("Resource title").fill("Plant worksheet");
  await page.getByLabel("Chapter", { exact: true }).fill("Sampling");
  await page.getByLabel("Private PDF").setInputFiles({ name:"worksheet.pdf", mimeType:"application/pdf", buffer:Buffer.from("%PDF-1.7\n%%EOF") });
  await page.getByRole("button", { name: "Publish PDF" }).click();
  await expect(page.getByRole("button", { name: "Download PDF: Plant worksheet" })).toBeVisible();
  await roster.selectOption("rhea");
  await expect(channels.getByRole("button", { name: /Science community/ })).toHaveCount(0);
  await roster.selectOption("parent");
  await expect(page.getByText("Biology practical", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Download PDF: Plant/ })).toHaveCount(0);
});

test("community APIs reject direct signed-out requests and cross-site writes", async ({ request }) => {
  const channel = "55000000-0000-4000-8000-000000000030";
  for (const path of ["/api/community", "/api/community?section=audit", `/api/community?channel=${channel}`, `/api/community/resource/${channel}`]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  const data = { action:"post", payload:{ channel,kind:"question",body:"A question" } };
  expect((await request.post("/api/community", { data })).status()).toBe(401);
  expect((await request.post("/api/community", { data,headers:{ "Sec-Fetch-Site":"cross-site" } })).status()).toBe(403);
});
