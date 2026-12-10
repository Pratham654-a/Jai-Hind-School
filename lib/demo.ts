import type { AcademicSubject } from "./academic";
import type { Role } from "./catalog";

export const profiles = {
  student: { name: "Aarav Patil", detail: "Class 8 student" },
  teacher: { name: "Meera Kulkarni", detail: "Class 8 teacher" },
  parent: { name: "Neha Patil", detail: "Parent of Aarav Patil" },
  admin: { name: "Anjali Deshmukh", detail: "Demo school administrator" },
} satisfies Record<Role, { name: string; detail: string }>;

export type StudyTask = { id: string; title: string; date: string; done: boolean; subject?: AcademicSubject; combinationId?: string };
export type Progress = Record<string, { read: boolean; attempts: number; correct: boolean }>;

export function summarize(progress: Progress) {
  const entries = Object.values(progress);
  return {
    read: entries.filter(entry => entry.read).length,
    mastered: entries.filter(entry => entry.correct).length,
    attempts: entries.reduce((total, entry) => total + entry.attempts, 0),
  };
}
