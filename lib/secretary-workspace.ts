import type { AcademicSubject, Stream } from "./academic";
import type { Grade } from "./catalog";
import type { CommunityEvent } from "./community";
import type { Draft, SecretaryEvidence, SecretaryKind } from "./secretary";

export type Context = { id: string; name: string; grade: Grade; scopes: { id: string; label: string; stream: Stream; subjects: AcademicSubject[] }[] };
export type Learner = { id: string; name: string; room: string };
export type Destination = { room: string; subject: string; combination: string; channel: string; student: string; assignment: string; grade: string; period: "weekly" | "monthly" };
export type History = { id: string; kind: SecretaryKind; classroom: string; payload: Draft & Omit<Destination, "room">;
  state: "pending" | "approved" | "rejected"; audit?: { state: string; at: string }[] };
export type Work = { student: string; name: string; response: string; feedback: string | null; grade: number | null; submitted: string };
export type Homework = { id: string; title: string; subject: string; instructions: string; rubric: string; due_date: string; classroom_id: string;
  combination_id: string | null; release: string | null; eligible?: { id: string; name: string }[]; work: Work[] };
export type Evidence = SecretaryEvidence;
export type Gap = { lesson_id: string; grade: Grade; stream: Stream; subject: AcademicSubject; attempts: number; missed: number };
export type Workspace = { history: History[]; homework: Homework[]; reports: { id: string; learner: string; title: string; body: string; period: string; periodStart: string }[]; gaps: Gap[] };
export const emptyWorkspace: Workspace = { history: [], homework: [], reports: [], gaps: [] };
export type Calendar = CommunityEvent[];

export function indiaDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function demoSecretaryEvidence(
  workspace: Workspace,
  student: string,
  classroom: string,
  period: "weekly" | "monthly",
  today = indiaDate()
): Evidence {
  const days = period === "weekly" ? 6 : 29;
  const sinceDate = new Date(`${today}T00:00:00Z`);
  sinceDate.setUTCDate(sinceDate.getUTCDate() - days);
  const since = sinceDate.toISOString().slice(0, 10);
  const assignments = workspace.homework.filter(item =>
    item.classroom_id === classroom && item.due_date >= since && item.due_date <= today &&
    (!item.release || item.release <= today) && item.eligible?.some(learner => learner.id === student)
  );
  const work = assignments.flatMap(item => item.work.filter(submission => submission.student === student));
  const graded = work.filter(submission => submission.grade !== null);
  const gaps = workspace.gaps;
  const subjectForWork = (submission: Work) => assignments.find(item => item.work.includes(submission))?.subject;
  const strengths = new Set(graded.filter(submission => (submission.grade ?? 0) >= 75)
    .flatMap(submission => {
      const subject = subjectForWork(submission);
      return subject ? [subject] : [];
    }));
  const review = new Set([
    ...graded.filter(submission => (submission.grade ?? 100) < 60)
      .flatMap(submission => {
        const subject = subjectForWork(submission);
        return subject ? [subject] : [];
      }),
    ...gaps.filter(item => item.missed > 0).map(item => item.subject),
  ]);
  const assessed = gaps.reduce((total, item) => total + item.attempts, 0);
  return {
    since,
    due: assignments.length,
    completed: work.length,
    assessed,
    correct: gaps.reduce((total, item) => total + item.attempts - item.missed, 0),
    writtenAssessed: graded.length,
    averageGrade: graded.length ? Math.round(graded.reduce((total, item) => total + (item.grade ?? 0), 0) / graded.length) : null,
    strengths: [...strengths],
    review: [...review],
  };
}
