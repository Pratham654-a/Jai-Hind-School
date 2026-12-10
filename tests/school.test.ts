import assert from "node:assert/strict";
import test from "node:test";
import { curriculum } from "../lib/curriculum";
import { learningMetrics, recommendPractice, subjectPerformance, type Activity } from "../lib/school";
import { getTutor, parseTutorRequest } from "../lib/tutor";

test("every grade and subject has original instruction and a distinct practice question", () => {
  assert.equal(curriculum.length, 8);
  for (const level of curriculum) {
    assert.equal(level.subjects.length, 4);
    for (const subject of level.subjects) {
      assert.equal(subject.chapters.length, 1);
      const [foundation, practice] = subject.chapters[0].topics;
      assert.notEqual(foundation.lesson.question, practice.lesson.question);
      assert.ok(practice.lesson.options[practice.lesson.answer]);
      assert.ok(foundation.revision.length > 0);
    }
  }
});

const attempt: Activity = { id: "attempt", date: "2026-12-10", grade: 8, subject: "Mathematics", topic: 0, kind: "quiz", correct: false };

test("adaptive practice recommends an alternate question, then clears resolved weaknesses", () => {
  assert.deepEqual(recommendPractice([attempt]), [{ grade: 8, subject: "Mathematics", topic: 1, title: "Linear equations", misses: 1 }]);
  assert.deepEqual(recommendPractice([attempt, { ...attempt, correct: true }]), []);
  assert.equal(recommendPractice([], { "8:Mathematics": { read: false, attempts: 9, correct: false } })[0].misses, 3);
});

test("learning metrics count recent activity, consecutive dates and accuracy", () => {
  const activity = [attempt, { ...attempt, date: "2026-12-09", correct: true }, { ...attempt, date: "2026-12-01" }];
  const metrics = learningMetrics(activity, new Date(2026, 11, 10, 12));
  assert.equal(metrics.today, 1);
  assert.equal(metrics.streak, 2);
  assert.equal(metrics.week.length, 2);
  assert.deepEqual(subjectPerformance(activity)[0], { subject: "Mathematics", attempts: 3, correct: 1 });
});

test("tutor gives Marathi and Hindi steps and intercepts personal details before provider calls", async context => {
  const request = { grade: 8, subject: "Mathematics", question: "Explain step by step" } as const;
  assert.match((await getTutor({}).answer({ ...request, locale: "mr" })).reply, /दोन्ही बाजूं/);
  assert.match((await getTutor({}).answer({ ...request, locale: "hi" })).reply, /दोनों तरफ़/);
  const mocked = context.mock.method(globalThis, "fetch", async () => Response.json({}));
  const tutor = getTutor({ TUTOR_PROVIDER: "openai-compatible", TUTOR_MODEL: "local", TUTOR_BASE_URL: "http://localhost:11434/v1" });
  assert.equal((await tutor.answer({ ...request, question: "My email is student@example.org." })).mode, "safety");
  assert.equal((await tutor.answer({ ...request, question: "I want to hurt myself" })).mode, "safety");
  assert.equal(mocked.mock.callCount(), 0);
  assert.equal(parseTutorRequest({ ...request, topic: 4 }), undefined);
  assert.equal(parseTutorRequest({ ...request, history: [{ prompt: null }] }), undefined);
});
