/**
 * Integration smoke test against a disposable, configured school.
 * Writes one assignment, one submission, one study goal and one announcement
 * using fictional, pre-provisioned accounts. Do not run on a real school.
 */
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";

function required(name: string) {
  const value = process.env[name];
  assert.ok(value, `Set ${name}`);
  return value;
}

async function smoke() {
  const url = required("TEST_SCHOOL_APP_URL");
  const fixtures = (["TEACHER", "STUDENT", "PARENT", "ADMIN", "UNRELATED"] as const).map(role => ({
    role, email: required(`TEST_SCHOOL_${role}_EMAIL`), password: required(`TEST_SCHOOL_${role}_PASSWORD`),
  }));
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  const stamp = Date.now().toString(36);
  const title = `Fictional integration quiz ${stamp}`;
  const announcement = `Fictional integration notice ${stamp}`;
  const goal = `Fictional integration goal ${stamp}`;
  try {
    const sessions = await Promise.all(fixtures.map(async ({ role, email, password }) => {
      const context = await browser.newContext({ baseURL: url });
      const page = await context.newPage();
      await page.goto("/sign-in");
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL(/\/school$/);
      await page.getByRole("heading", { name: /^Welcome,/ }).waitFor();
      assert.equal(await page.getByRole("alert").filter({ hasText: "Some school records" }).count(), 0, `${role} school workspace reported a load error`);
      assert.ok((await context.cookies()).some(cookie => cookie.name.includes("auth-token") && cookie.httpOnly));
      return page;
    }));
    const [teacher, student, parent, admin, unrelated] = sessions;
    for (const page of [teacher, student, admin]) {
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      assert.deepEqual(result.violations.map(({ id, nodes }) => ({ id, elements: nodes.map(node => node.target) })), []);
    }
    await teacher.getByLabel("Assignment title").fill(title);
    await teacher.getByLabel("Due date").fill("2030-06-01");
    await teacher.getByLabel("Instructions").fill("Solve the equation.");
    await teacher.getByText("Add an optional graded quiz").click();
    await teacher.getByLabel("Quiz question").fill("Solve x + 1 = 4.");
    for (const [index, answer] of ["3", "4", "5"].entries()) {
      await teacher.getByRole("textbox", { name: `Option ${index + 1}`, exact: true }).fill(answer);
    }
    await teacher.getByRole("button", { name: "Publish assignment" }).click();
    await teacher.getByRole("heading", { name: title }).waitFor();

    await student.reload();
    const assignment = student.getByRole("listitem").filter({ has: student.getByRole("heading", { name: title }) });
    await assignment.getByRole("radio", { name: "3", exact: true }).check();
    await assignment.getByRole("button", { name: "Submit quiz" }).click();
    await assignment.getByText("Your submission").waitFor();
    assert.match(await assignment.innerText(), /Correct/);
    await student.getByLabel("Study goal", { exact: true }).fill(goal);
    await student.getByLabel("Study date").fill("2030-06-02");
    await student.getByRole("button", { name: "Add study goal" }).click();
    await student.getByText(goal, { exact: true }).waitFor();
    await student.getByRole("button", { name: "Mark lesson as read" }).click();
    await student.getByText("Read · 0 attempts · In progress").waitFor();

    await parent.reload();
    await parent.getByText(goal, { exact: true }).waitFor();
    await parent.getByRole("heading", { name: title }).waitFor();
    await unrelated.reload();
    assert.equal(await unrelated.getByText(goal, { exact: true }).count(), 0);
    assert.equal(await unrelated.getByRole("heading", { name: title }).count(), 0);

    await admin.getByLabel("Announcement title").fill(announcement);
    await admin.getByLabel("Announcement details").fill("Fictional school announcement from the integration test.");
    await admin.getByRole("button", { name: "Publish announcement" }).click();
    await admin.getByRole("heading", { name: announcement }).waitFor();
    await student.reload();
    await student.getByRole("heading", { name: announcement }).waitFor();
    await unrelated.reload();
    assert.equal(await unrelated.getByRole("heading", { name: announcement }).count(), 0);

    const expectedTutor = process.env.TEST_SCHOOL_TUTOR_EXPECTED;
    if (expectedTutor) {
      const prompt = { grade: 8, subject: "Mathematics", question: "Show a worked example", live: true };
      const anonymous = await browser.newContext({ baseURL: url });
      const blocked = await anonymous.request.post("/api/tutor", { data: prompt });
      assert.equal(blocked.status(), 401);
      await anonymous.close();
      const connected = await student.request.post("/api/tutor", { data: prompt });
      assert.equal(connected.status(), 200);
      const reply = await connected.json() as { mode: string; reply: string };
      assert.equal(reply.mode, "ai");
      assert.ok(reply.reply.includes(expectedTutor));
      await admin.reload();
      await admin.getByRole("heading", { name: "Connected tutor usage" }).waitFor();
      assert.match(await admin.locator("#usage").innerText(), /[1-9]\d* requests/);
    }
    await student.getByRole("button", { name: "Sign out" }).click();
    await student.waitForURL(/\/sign-in$/);
    await student.goto("/school");
    await student.waitForURL(/\/sign-in$/);
    console.log("Live school smoke passed: sign-in, cookies, persistence, cross-school isolation and sign-out.");
  } finally {
    await browser.close();
  }
}

void smoke().catch(error => { console.error(error); process.exitCode = 1; });
