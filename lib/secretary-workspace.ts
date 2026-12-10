import type { AcademicSubject, Stream } from "./academic";
import type { Grade } from "./catalog";
import type { CommunityEvent } from "./community";
import type { Draft, SecretaryKind } from "./secretary";

export type Context = { id: string; name: string; grade: Grade; scopes: { id: string; label: string; stream: Stream; subjects: AcademicSubject[] }[] };
export type Learner = { id: string; name: string; room: string };
export type Destination = { room: string; subject: string; combination: string; channel: string; student: string; assignment: string; grade: string; period: "weekly" | "monthly" };
export type History = { id: string; kind: SecretaryKind; classroom: string; payload: Draft & Omit<Destination, "room">;
  state: "pending" | "approved" | "rejected"; audit?: { state: string; at: string }[] };
export type Work = { student: string; name: string; response: string; feedback: string | null; grade: number | null; submitted: string };
export type Homework = { id: string; title: string; subject: string; instructions: string; rubric: string; due_date: string; classroom_id: string;
  combination_id: string | null; release: string | null; eligible?: { id: string; name: string }[]; work: Work[] };
export type Evidence = { since: string; due: number; completed: number; assessed: number; correct: number; writtenAssessed: number; averageGrade: number | null; strengths: string[]; review: string[] };
export type Gap = { lesson_id: string; grade: Grade; stream: Stream; subject: AcademicSubject; attempts: number; missed: number };
export type Workspace = { history: History[]; homework: Homework[]; reports: { id: string; learner: string; title: string; body: string; period: string; periodStart: string }[]; gaps: Gap[] };
export const emptyWorkspace: Workspace = { history: [], homework: [], reports: [], gaps: [] };
export type Calendar = CommunityEvent[];

export function indiaDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
