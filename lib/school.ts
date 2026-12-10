import type { AcademicSubject } from "./academic";
import { grades, subjects, lessonKey, type Grade, type Subject } from "./catalog";
import { getChapter } from "./curriculum";
import type { Progress } from "./demo";

export type Activity = { id: string; date: string; grade: Grade; subject: Subject; topic: number; kind: "read" | "quiz"; correct?: boolean };
export type Assignment = { id: string; title: string; grade: Grade; subject: AcademicSubject; combinationId?: string; due: string; instructions: string; quiz?: { question: string; options: string[]; answer: number } };
export type Submission = { date: string; correct?: boolean };
export type Person = { id: string; name: string; grade: Grade; role: "student" | "teacher" };
export type Notice = { id: string; title: string; body: string; date: string };
export type School = { people: Person[]; classes: Grade[]; subjects: Subject[]; assignments: Assignment[]; announcements: Notice[]; events: Notice[] };

export function dateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function offsetDate(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return dateKey(result);
}

export const demoSchool: School = {
  classes: [...grades], subjects: [...subjects],
  people: [
    { id: "aarav", name: "Aarav Patil", grade: 8, role: "student" },
    { id: "sana", name: "Sana Shaikh", grade: 8, role: "student" },
    { id: "vihaan", name: "Vihaan Jadhav", grade: 8, role: "student" },
    { id: "meera", name: "Meera Kulkarni", grade: 8, role: "teacher" },
  ],
  assignments: [{ id: "equations", title: "Equation practice", grade: 8, subject: "Mathematics", due: "2026-12-14", instructions: "Work through the sample chapter and write down how each operation keeps the equation balanced." }],
  announcements: [{ id: "library", title: "Library study hours", body: "The school library opens at 4 p.m. this Friday for an optional study session.", date: "2026-12-10" }],
  events: [{ id: "science", title: "Science showcase", body: "Bring a short explanation of your classroom experiment.", date: "2026-12-18" }],
};

export interface PracticeRecommendation { grade: Grade; subject: Subject; topic: number; misses: number; title: string }

export function recommendPractice(activity: Activity[], progress: Progress = {}): PracticeRecommendation[] {
  const attempts = new Map<string, Activity[]>();
  for (const event of activity) {
    if (event.kind !== "quiz") continue;
    const key = `${lessonKey(event.grade, event.subject)}:${event.topic}`;
    attempts.set(key, [...(attempts.get(key) ?? []).slice(-2), event]);
  }
  const recommendations: PracticeRecommendation[] = [];
  for (const recent of attempts.values()) {
    const latest = recent.at(-1)!;
    const misses = recent.filter(item => item.correct === false).length;
    if (latest.correct || !misses) continue;
    recommendations.push({ grade: latest.grade, subject: latest.subject, topic: latest.topic === 0 ? 1 : 0, misses,
      title: getChapter(latest.grade, latest.subject).topics[0].title });
  }
  for (const grade of grades) for (const subject of subjects) {
    const previous = progress[lessonKey(grade, subject)];
    if (previous?.attempts && !previous.correct && !attempts.has(`${lessonKey(grade, subject)}:0`)) {
      recommendations.push({ grade, subject, topic: 1, misses: Math.min(3, previous.attempts), title: getChapter(grade, subject).title });
    }
  }
  return recommendations.sort((a, b) => b.misses - a.misses);
}

export function learningMetrics(activity: Activity[], today = new Date()) {
  const dates = new Set(activity.map(event => event.date));
  let streak = 0;
  let offset = dates.has(dateKey(today)) ? 0 : -1;
  while (dates.has(offsetDate(today, offset))) { streak++; offset--; }
  const week = activity.filter(event => event.date >= offsetDate(today, -6) && event.date <= dateKey(today));
  return { streak, today: activity.filter(event => event.date === dateKey(today)).length, week };
}

export function subjectPerformance(activity: Activity[]) {
  return subjects.map(subject => {
    const quizzes = activity.filter(event => event.kind === "quiz" && event.subject === subject);
    return { subject, attempts: quizzes.length, correct: quizzes.filter(event => event.correct).length };
  });
}

export function newId() {
  return crypto.randomUUID();
}

export const sampleLearnerActivity: Readonly<Record<string, Activity[]>> = {
  sana: [
    { id: "sana-read", date: "2026-12-09", grade: 8, subject: "Science", topic: 0, kind: "read" },
    { id: "sana-science", date: "2026-12-09", grade: 8, subject: "Science", topic: 0, kind: "quiz", correct: true },
    { id: "sana-maths", date: "2026-12-10", grade: 8, subject: "Mathematics", topic: 0, kind: "quiz", correct: false },
  ],
  vihaan: [
    { id: "vihaan-read", date: "2026-12-09", grade: 8, subject: "English", topic: 0, kind: "read" },
    { id: "vihaan-english", date: "2026-12-10", grade: 8, subject: "English", topic: 0, kind: "quiz", correct: true },
    { id: "vihaan-maps", date: "2026-12-10", grade: 8, subject: "Social Studies", topic: 0, kind: "quiz", correct: false },
  ],
};
