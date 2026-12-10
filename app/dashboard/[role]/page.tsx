import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { liveTutorAvailable } from "@/lib/tutor";
import { grades, roles, subjects, type Grade, type Role, type Subject } from "@/lib/catalog";

export default async function DashboardPage({ params, searchParams }: {
  params: Promise<{ role: string }>;
  searchParams: Promise<{ grade?: string; subject?: string; view?: string }>;
}) {
  const { role } = await params;
  if (!roles.includes(role as Role)) notFound();
  const { grade, subject, view } = await searchParams;
  const selected = Number(grade) as Grade;
  return <Dashboard role={role as Role} initialGrade={grades.includes(selected) ? selected : 8}
    initialSubject={subjects.includes(subject as Subject) ? subject as Subject : undefined} initialView={view} liveTutor={liveTutorAvailable()} />;
}
