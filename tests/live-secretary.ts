/** Optional HTTP integration using a disposable configured school and fictional fixtures. */
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { indiaDate } from "../lib/secretary-workspace";

function env(key: string) {
  const value = process.env[key];
  assert.ok(value, `Set ${key}`);
  return value;
}

async function smoke() {
  const baseURL = env("TEST_SCHOOL_APP_URL");
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  try {
    const [teacher, student, parent, unrelated] = await Promise.all(["TEACHER","STUDENT","PARENT","UNRELATED"].map(async role => {
      const page = await (await browser.newContext({ baseURL })).newPage();
      await page.goto("/sign-in");
      await page.getByLabel("Email", { exact: true }).fill(env(`TEST_SCHOOL_${role}_EMAIL`));
      await page.getByLabel("Password", { exact: true }).fill(env(`TEST_SCHOOL_${role}_PASSWORD`));
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(/\/school$/);
      await page.goto("/school/secretary");
      return page;
    }));
    const title = `Fictional practice ${Date.now().toString(36)}`;
    await teacher.getByLabel("Teacher instructions", { exact: true }).fill("Create homework with a worked example.");
    await teacher.getByRole("button", { name: "Generate draft" }).click();
    await teacher.getByLabel("Draft title").fill(title);
    await teacher.getByLabel("Deadline or event date").fill(indiaDate());
    await teacher.getByRole("button", { name: "Save for review" }).click();
    await teacher.getByRole("button", { name: "Approve action" }).waitFor();
    await student.reload();
    assert.equal(await student.getByRole("heading", { name: title }).count(), 0);
    await teacher.getByRole("button", { name: "Approve action" }).click();
    await teacher.getByRole("heading", { name: title }).last().waitFor();
    await teacher.getByText("Homework · Approved", { exact: true }).first().waitFor();
    await student.reload();
    const homework = student.getByRole("listitem").filter({ has: student.getByRole("heading", { name: title }) });
    await homework.getByLabel("Your homework response").fill("The fictional learner explains how the worked example applies.");
    await homework.getByRole("button", { name: "Submit written homework" }).click();
    await homework.getByText(/Fictional student/).waitFor();
    await teacher.reload();
    const teacherHomework = teacher.getByRole("listitem").filter({ has: teacher.getByRole("heading", { name: title }), hasText: "Submissions" });
    await teacherHomework.getByText(/Fictional student/).click();
    await teacherHomework.getByRole("button", { name: "Draft feedback" }).click();
    await teacher.getByLabel("Draft content").fill("Show the final check in your explanation.");
    await teacher.getByLabel("Grade out of 100 (optional)").fill("86");
    await teacher.getByRole("button", { name: "Save for review" }).click();
    await teacher.getByRole("button", { name: "Approve action" }).click();
    await teacher.getByText("Homework feedback · Approved", { exact: true }).first().waitFor();
    await parent.reload();
    const parentHomework = parent.getByRole("listitem").filter({ has: parent.getByRole("heading", { name: title }) });
    await parentHomework.getByText(/Fictional student/).click();
    await parentHomework.getByText(/Show the final check.*86\/100/).waitFor();
    assert.equal(await unrelated.getByRole("heading", { name: title }).count(), 0);

    await teacher.getByLabel("Action type").selectOption("parent");
    await teacher.getByLabel("Learner").selectOption({ index: 1 });
    await teacher.getByRole("button", { name: "Use academic evidence" }).click();
    await teacher.getByLabel("Draft title").fill(title + " report");
    await teacher.getByRole("button", { name: "Save for review" }).click();
    await teacher.getByRole("button", { name: "Approve action" }).click();
    await teacher.getByText("Parent summary · Approved", { exact: true }).first().waitFor();
    await parent.reload();
    await parent.getByRole("heading", { name: title + " report", exact: true }).waitFor();
    await unrelated.reload();
    assert.equal(await unrelated.getByRole("heading", { name: title + " report", exact: true }).count(), 0);

    const forbidden = await unrelated.request.post("/api/secretary", { data: { operation: "approve" } });
    assert.equal(forbidden.status(), 403);
    const anonymous = await browser.newContext({ baseURL });
    const unauthorized = await anonymous.request.post("/api/secretary", { data: { operation: "propose" } });
    assert.equal(unauthorized.status(), 401);
    console.log("Secretary smoke passed: authenticated approval, written submission, feedback, linked report and direct HTTP denials.");
  } finally { await browser.close(); }
}

void smoke().catch(error => { console.error(error); process.exitCode = 1; });
