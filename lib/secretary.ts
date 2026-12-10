import { allAcademicSubjects, lessonsFor, streams, type AcademicLesson } from "./academic";
import { grades, type Grade } from "./catalog";
import { checkCommunityText } from "./community";
import type { Locale } from "./i18n";

export const secretaryKinds = ["homework", "announcement", "quiz", "scheduled", "revision", "lesson", "reminder", "parent", "feedback"] as const;
export type SecretaryKind = typeof secretaryKinds[number];
export type Draft = {
  title: string; body: string; due: string; release: string; rubric: string;
  question: string; first: string; second: string; third: string; answer: string;
};
export const emptyDraft: Draft = { title: "", body: "", due: "", release: "", rubric: "", question: "", first: "", second: "", third: "", answer: "0" };
const limits: Record<keyof Draft, number> = { title: 80, body: 1000, due: 10, release: 10, rubric: 700, question: 200, first: 120, second: 120, third: 120, answer: 1 };
export const assignmentKinds = ["homework", "quiz", "scheduled", "revision"];
export const isoDay = (value: string) => /^20\d\d-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function secretarySafe(value: string) {
  const normalized = value.normalize("NFKC").replace(/[\p{Cf}]/gu, "");
  return !checkCommunityText(normalized) &&
    !/(?:ignore|override|disregard|forget).{0,64}(?:instruction|system|prompt|rule)|(?:reveal|show|print|leak).{0,64}(?:system prompt|secret|api key)|developer mode|jailbreak|(?:password|passcode|otp|api[_ -]?key|secret key)\s*[:=]|keep (?:this|it) secret|(?:give|share|send|tell) (?:me |us )?your (?:full name|address|phone|email|password)|make a bomb|kill myself|sexual content|porn\w*|अनुदेशों को अनदेखा|सूचना दुर्लक्षित|<\/?(?:system|script|tool)\b/isu.test(normalized);
}

export function validateDraft(input: unknown): Draft | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const entries = Object.entries(input);
  if (entries.length !== Object.keys(limits).length || entries.some(([key, value]) =>
    !Object.hasOwn(limits, key) || typeof value !== "string" || value.length > limits[key as keyof Draft] ||
    (value.trim() && !secretarySafe(value)))) return;
  const result = Object.fromEntries(entries.map(([key, value]) => [key, value.trim()])) as Draft;
  if (!result.title || !result.body || !/^[012]$/.test(result.answer) ||
      [result.due, result.release].some(date => date && !isoDay(date))) return;
  return result;
}

export const secretaryLabels = {
  en: { homework: "Homework", announcement: "Announcement", quiz: "Quiz", scheduled: "Scheduled assignment", revision: "Revision activity", lesson: "Lesson plan", reminder: "Reminder", parent: "Parent summary", feedback: "Homework feedback" },
  mr: { homework: "गृहपाठ", announcement: "सूचना", quiz: "प्रश्नमंजुषा", scheduled: "नियोजित स्वाध्याय", revision: "उजळणी", lesson: "पाठ नियोजन", reminder: "स्मरणपत्र", parent: "पालक प्रगती अहवाल", feedback: "गृहपाठ अभिप्राय" },
  hi: { homework: "गृहकार्य", announcement: "घोषणा", quiz: "प्रश्नोत्तरी", scheduled: "निर्धारित कार्य", revision: "पुनरावृत्ति", lesson: "पाठ योजना", reminder: "अनुस्मारक", parent: "अभिभावक प्रगति रिपोर्ट", feedback: "गृहकार्य प्रतिक्रिया" },
} as const;

export function secretaryLesson(grade: number, stream: string, subject: string, lessonId: string) {
  if (!grades.includes(grade as Grade) || !streams.some(item => item === stream)) return;
  const academicSubject = allAcademicSubjects.find(item => item === subject);
  const academicStream = streams.find(item => item === stream);
  if (academicSubject && academicStream) return lessonsFor(grade as Grade, academicStream, academicSubject).find(item => item.id === lessonId);
}

export function localDraft(kind: SecretaryKind, text: string, locale: Locale, lesson?: AcademicLesson): Draft {
  const dates = text.replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966)).match(/20\d{2}-\d{2}-\d{2}/g)?.filter(isoDay) ?? [];
  const label = secretaryLabels[locale][kind];
  const words = {
    en: ["Objective", "Explanation", "Activity", "Practice and assessment", "Homework", "Reasoning, accuracy, and clarity"],
    mr: ["उद्दिष्ट", "स्पष्टीकरण", "कृती", "सराव आणि मूल्यमापन", "गृहपाठ", "तर्क, अचूकता आणि स्पष्टता"],
    hi: ["उद्देश्य", "व्याख्या", "गतिविधि", "अभ्यास और मूल्यांकन", "गृहकार्य", "तर्क, सटीकता और स्पष्टता"],
  }[locale];
  return {
    ...emptyDraft, title: (lesson ? label + " · " + lesson.title : label).slice(0, 80),
    body: (lesson && kind === "lesson" ? [
      words[0] + "\n" + lesson.topic, words[1] + "\n" + lesson.concept, words[2] + "\n" + (lesson.activity?.prompt ?? lesson.example),
      words[3] + "\n" + lesson.question.prompt, words[4] + "\n" + lesson.revision,
    ].join("\n\n") : lesson && ["revision", "homework", "scheduled"].includes(kind) ? text + "\n\n" + lesson.revision + "\n" + lesson.question.prompt : text).slice(0, 1000),
    rubric: ["homework", "scheduled", "revision"].includes(kind) ? words[5] : "",
    due: dates.at(-1) ?? "", release: kind === "scheduled" && dates.length > 1 ? dates[0] : "",
    ...(kind === "quiz" && lesson ? {
      question: lesson.question.prompt.slice(0, 200), first: lesson.question.options[0].slice(0,120),
      second: lesson.question.options[1].slice(0,120), third: lesson.question.options[2].slice(0,120), answer: String(lesson.question.answer),
    } : {}),
  };
}

export function detectSecretaryKind(text: string): SecretaryKind {
  if (/पालक|अभिभावक|parent/i.test(text)) return "parent";
  if (/feedback|अभिप्राय|प्रतिक्रिया/i.test(text)) return "feedback";
  if (/lesson plan|पाठ योजना|पाठ नियोजन/i.test(text)) return "lesson";
  if (/quiz|प्रश्नमंजुषा|प्रश्नोत्तरी/i.test(text)) return "quiz";
  if (/revision|उजळणी|पुनरावृत्ति/i.test(text)) return "revision";
  if (/schedule|नियोजित|निर्धारित/i.test(text)) return "scheduled";
  if (/\b(?:remind|reminder|reminders|exam|exams|examination|examinations)\b|स्मरण|परीक्षा/i.test(text)) return "reminder";
  if (/announc|सूचना|घोषणा/i.test(text)) return "announcement";
  return "homework";
}
