"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSchoolIdentity } from "@/lib/school-auth";
import { allAcademicSubjects, validCombination, type AcademicSubject, type Combination } from "@/lib/academic";
import { grades, subjects, type Grade, type Role, type Subject } from "@/lib/catalog";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = /^\d{4}-\d{2}-\d{2}$/;
const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const finish = (status: string, section = "", params?: URLSearchParams): never => {
  if (["saved", "correct", "practice"].includes(status)) revalidatePath("/school");
  const query = new URLSearchParams(params);
  query.set("status", status);
  redirect(`/school?${query.toString()}${section ? `#${section}` : ""}`);
};

async function requireRole(roles: Role[]) {
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") redirect("/sign-in");
  if (!roles.includes(identity.profile.role)) finish("forbidden");
  return identity;
}

export async function manageClass(data: FormData) {
  const { client, profile } = await requireRole(["admin"]);
  const grade = Number(field(data, "grade"));
  const name = field(data, "name");
  const division = field(data, "division");
  if (division.length > 40 || !grades.includes(grade as Grade) || !name || name.length > 80) finish("invalid", "classes");
  const { error } = await client.from("classrooms").insert({ school_id: profile.school_id, grade, name, division: division || null });
  finish(error ? "failed" : "saved", "classes");
}

export async function setDivision(data: FormData) {
  const { client } = await requireRole(["admin"]);
  const classroom = field(data, "classroom");
  const division = field(data, "division");
  if (!uuid.test(classroom) || division.length > 40) finish("invalid", "classes");
  const { error } = await client.rpc("community_set_division", { p_classroom: classroom, p_division: division || null });
  if (!error) revalidatePath("/school/community");
  finish(error ? "failed" : "saved", "classes");
}

export async function manageRelationship(data: FormData) {
  const { client, profile } = await requireRole(["admin"]);
  const type = field(data, "type");
  const first = field(data, "first");
  const second = field(data, "second");
  const remove = field(data, "operation") === "remove";
  if (!uuid.test(first) || !uuid.test(second)) finish("invalid", "classes");
  if (type === "parent") {
    const result = remove
      ? await client.from("parent_students").delete().eq("parent_id", first).eq("student_id", second)
      : await client.from("parent_students").insert({ school_id: profile.school_id, parent_id: first, student_id: second });
    finish(result.error ? "failed" : "saved", "classes");
  }
  if (type !== "student" && type !== "teacher") finish("invalid", "classes");
  const result = remove
    ? await client.from("classroom_members").delete().eq("classroom_id", first).eq("profile_id", second).eq("role", type)
    : await client.from("classroom_members").insert({ school_id: profile.school_id, classroom_id: first, profile_id: second, role: type });
  finish(result.error ? "failed" : "saved", "classes");
}

export async function publishAssignment(data: FormData) {
  const { client } = await requireRole(["teacher", "admin"]);
  const classroom = field(data, "classroom");
  const combination = field(data, "combination");
  const title = field(data, "title");
  const subject = field(data, "subject");
  const due = field(data, "due");
  const instructions = field(data, "instructions");
  const question = field(data, "question");
  const options = ["option1", "option2", "option3"].map(key => field(data, key));
  const answer = Number(field(data, "answer"));
  if (!uuid.test(classroom) || !title || title.length > 80 || (combination ? !uuid.test(combination) || !allAcademicSubjects.includes(subject as AcademicSubject) : !subjects.includes(subject as Subject)) ||
    !date.test(due) || !instructions || instructions.length > 1000 ||
    (question && (question.length > 200 || options.some(option => !option || option.length > 120) || ![0, 1, 2].includes(answer)))) finish("invalid", "assignments");
  const args = { p_class: classroom, p_title: title, p_subject: subject, p_due: due, p_instructions: instructions,
    p_question: question || null, p_options: question ? options : null, p_answer: question ? answer : null };
  const { error } = combination ? await client.rpc("publish_scoped_assignment", { ...args, p_combination: combination })
    : await client.rpc("publish_school_assignment", args);
  finish(error ? "failed" : "saved", "assignments");
}

export async function submitAssignment(data: FormData) {
  const { client } = await requireRole(["student"]);
  const id = field(data, "assignment");
  const option = field(data, "option");
  if (!uuid.test(id) || (option && !/^[0-2]$/.test(option))) finish("invalid", "assignments");
  const { error } = await client.rpc("submit_school_assignment", { p_assignment: id, p_option: option ? Number(option) : null });
  finish(error ? "failed" : "saved", "assignments");
}

export async function recordLearning(data: FormData) {
  const { client } = await requireRole(["student"]);
  const grade = Number(field(data, "grade"));
  const subject = field(data, "subject");
  const topic = field(data, "topic");
  const option = field(data, "option");
  if (!grades.includes(grade as Grade) || !subjects.includes(subject as Subject) ||
    !/^[01]$/.test(topic) || (option && !/^[0-2]$/.test(option))) finish("invalid", "curriculum");
  const result = await client.rpc("record_school_learning", { p_grade: grade, p_subject: subject, p_topic: Number(topic), p_option: option ? Number(option) : null });
  finish(result.error ? "failed" : !option ? "saved" : result.data ? "correct" : "practice", "curriculum",
    new URLSearchParams({ grade: String(grade), subject, topic, locale: field(data, "locale") }));
}

export async function manageStudyPlan(data: FormData) {
  const { client, profile } = await requireRole(["student"]);
  const operation = field(data, "operation");
  const id = field(data, "id");
  if (operation === "add") {
    const title = field(data, "title");
    const studyDate = field(data, "date");
    if (!title || title.length > 100 || !date.test(studyDate)) finish("invalid", "plans");
    const combination = field(data, "combination");
    const subject = field(data, "subject");
    if (combination && (!uuid.test(combination) || !allAcademicSubjects.includes(subject as AcademicSubject))) finish("invalid", "plans");
    const { error } = await client.from("study_goals").insert({ user_id: profile.id, title, study_date: studyDate,
      ...(combination && { combination_id: combination, subject }) });
    finish(error ? "failed" : "saved", "plans");
  }
  if (!uuid.test(id) || !["complete", "reopen", "remove"].includes(operation)) finish("invalid", "plans");
  const result = operation === "remove"
    ? await client.from("study_goals").delete().eq("id", id)
    : await client.from("study_goals").update({ done: operation === "complete" }).eq("id", id);
  finish(result.error ? "failed" : "saved", "plans");
}

export async function publishAnnouncement(data: FormData) {
  const { client } = await requireRole(["teacher", "admin"]);
  const title = field(data, "title");
  const body = field(data, "body");
  if (!title || title.length > 80 || !body || body.length > 1000) finish("invalid", "announcements");
  const { error } = await client.rpc("publish_school_announcement", { p_title: title, p_body: body });
  finish(error ? "failed" : "saved", "announcements");
}

export async function saveAcademicCombination(data: FormData) {
  const { client, profile } = await requireRole(["admin"]);
  const id = field(data, "id");
  const item: Combination = { id, label: field(data, "label"), year: field(data, "year") as Combination["year"],
    grade: Number(field(data, "grade")) as Grade, stream: field(data, "stream") as Combination["stream"],
    subjects: data.getAll("subjects").map(String) as AcademicSubject[] };
  if ((id && !uuid.test(id)) || !validCombination(item)) finish("invalid", "academic");
  const changes = { label: item.label, subjects: item.subjects };
  const result = id ? await client.from("academic_combinations").update(changes).eq("id", id).eq("school_id", profile.school_id).select("id").single() :
    await client.from("academic_combinations").insert({ ...changes, school_id: profile.school_id, grade: item.grade, academic_year: item.year, stream: item.stream });
  finish(result.error ? "failed" : "saved", "academic");
}

export async function changeAcademicTeaching(data: FormData) {
  const { client, profile } = await requireRole(["admin"]);
  const teacher = field(data, "teacher");
  const combination = field(data, "combination");
  const subject = field(data, "subject") as AcademicSubject;
  if (!uuid.test(teacher) || !uuid.test(combination) || !allAcademicSubjects.includes(subject)) finish("invalid", "academic");
  const result = field(data, "operation") === "remove"
    ? await client.from("academic_teaching").delete().eq("teacher_id", teacher).eq("combination_id", combination).eq("subject", subject)
    : await client.from("academic_teaching").insert({ teacher_id: teacher, combination_id: combination, subject, school_id: profile.school_id });
  finish(result.error ? "failed" : "saved", "academic");
}

export async function selectAcademicEnrollment(id: string) {
  const { client } = await requireRole(["student"]);
  if (typeof id !== "string" || !uuid.test(id)) throw new Error("Invalid combination");
  const result = await client.rpc("enroll_academic_combination", { p_combination: id });
  if (result.error) throw new Error("Enrollment could not be saved");
  revalidatePath("/school");
}

export async function saveAcademicAttempt(id: string, lesson: string, option: number) {
  const { client } = await requireRole(["student"]);
  if (!uuid.test(id) || typeof lesson !== "string" || lesson.length > 150 || ![0, 1, 2].includes(option)) throw new Error("Invalid attempt");
  const result = await client.rpc("record_academic_attempt", { p_combination: id, p_lesson: lesson, p_option: option });
  if (result.error) throw new Error("Attempt could not be saved");
  revalidatePath("/school");
}

export async function saveAcademicBookmark(id: string, lesson: string, saved: boolean) {
  const { client } = await requireRole(["student"]);
  if (!uuid.test(id) || typeof lesson !== "string" || lesson.length > 150 || typeof saved !== "boolean") throw new Error("Invalid bookmark");
  const result = await client.rpc("set_academic_bookmark", { p_combination: id, p_lesson: lesson, p_saved: saved });
  if (result.error) throw new Error("Bookmark could not be saved");
  revalidatePath("/school");
}

export async function saveAcademicMock(id: string, answers: Record<string, number>) {
  const { client } = await requireRole(["student"]);
  if (!uuid.test(id) || !answers || typeof answers !== "object" || Array.isArray(answers) || Object.keys(answers).length > 9 ||
      Object.entries(answers).some(([key, value]) => key.length > 150 || ![0, 1, 2].includes(value))) throw new Error("Invalid mock");
  const result = await client.rpc("record_academic_mock", { p_combination: id, p_answers: answers });
  if (result.error) throw new Error("Mock could not be saved");
  revalidatePath("/school");
}
