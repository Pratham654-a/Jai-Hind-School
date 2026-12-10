import assert from "node:assert/strict";
import test from "node:test";
import { checkAnswer, getLesson, grades, lessonKey, subjects } from "../lib/catalog";
import { summarize } from "../lib/demo";
import { getTutor, parseTutorRequest } from "../lib/tutor";

test("every grade and subject has a valid sample chapter and quiz", () => {
  const keys = new Set<string>();
  for (const grade of grades) {
    for (const subject of subjects) {
      const lesson = getLesson(grade, subject);
      keys.add(lessonKey(grade, subject));
      assert.ok(lesson.title && lesson.concept && lesson.example && lesson.explanation);
      assert.ok(checkAnswer(lesson, lesson.answer));
      assert.equal(checkAnswer(lesson, -1), false);
      assert.equal(checkAnswer(lesson, (lesson.answer + 1) % lesson.options.length), false);
    }
  }
  assert.equal(keys.size, 32);
});

test("progress counts lessons, best results and attempts independently", () => {
  assert.deepEqual(summarize({
    "8:Mathematics": { read: true, attempts: 2, correct: true },
    "8:Science": { read: false, attempts: 1, correct: false },
  }), { read: 1, mastered: 1, attempts: 3 });
});

test("tutor request validation rejects malformed or oversized prompts", () => {
  for (const invalid of [null, {}, { grade: 4, subject: "Mathematics", question: "Hello" },
    { grade: 8, subject: "Mathematics", question: "  " },
    { grade: 8, subject: "Mathematics", question: "a".repeat(1001) }]) {
    assert.equal(parseTutorRequest(invalid), undefined);
  }
  assert.deepEqual(parseTutorRequest({ grade: 8, subject: "Mathematics", question: " Hint? " }),
    { grade: 8, subject: "Mathematics", question: "Hint?" });
});

test("built-in tutor returns lesson-specific examples without configuration", async () => {
  const result = await getTutor({}).answer({ grade: 8, subject: "Mathematics", question: "Can you give an example?" });
  assert.deepEqual(result, { mode: "demo", reply: getLesson(8, "Mathematics").example });
});

test("configured tutor adapter sends lesson context to a compatible provider", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content: " Divide both sides. " } }] }));
  const adapter = getTutor({ TUTOR_PROVIDER: "openai-compatible", TUTOR_BASE_URL: "http://localhost:11434/v1/", TUTOR_MODEL: "local" });
  assert.deepEqual(await adapter.answer({ grade: 8, subject: "Mathematics", question: "Help" }), { mode: "ai", reply: "Divide both sides." });
  assert.equal(fetchMock.mock.callCount(), 1);
});
