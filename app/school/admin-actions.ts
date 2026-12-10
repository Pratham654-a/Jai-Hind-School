"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allAcademicSubjects, streams, validAcademicYear, type AcademicSubject, type Stream } from "@/lib/academic";
import { attendanceStatuses, feedbackCategories, isValidPhone, isValidThresholds, type AttendanceStatus, type FeedbackCategory } from "@/lib/batch7";
import { type Role } from "@/lib/catalog";
import { getSchoolIdentity } from "@/lib/school-auth";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const timeRe = /^\d{2}:\d{2}(:\d{2})?$/;
const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

function finish(status: string, section = ""): never {
  if (status === "saved") revalidatePath("/school");
  const query = new URLSearchParams({ status });
  redirect(`/school?${query.toString()}${section ? `#${section}` : ""}`);
}

async function requireRole(roles: Role[], section = "") {
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") redirect("/sign-in");
  if (!roles.includes(identity.profile.role)) finish("forbidden", section);
  return identity;
}

export async function saveAttendanceThresholds(data: FormData) {
  const { client } = await requireRole(["admin"], "school-admin");
  const min = Number(field(data, "minThreshold"));
  const warn = Number(field(data, "warnThreshold"));
  if (!isValidThresholds(min, warn)) finish("invalid", "school-admin");
  const { error } = await client.rpc("update_school_attendance_settings", { p_min: min, p_warn: warn });
  finish(error ? "failed" : "saved", "school-admin");
}

export async function saveClassroomDetails(data: FormData) {
  const { client } = await requireRole(["admin"], "school-admin");
  const classroom = field(data, "classroom");
  const division = field(data, "division");
  const year = field(data, "academicYear") || "2026–27";
  const capacity = Number(field(data, "capacity") || 40);
  const teacher = field(data, "classTeacher");
  if (
    !uuid.test(classroom) ||
    !division ||
    division.length > 20 ||
    !validAcademicYear(year) ||
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    capacity > 200 ||
    (teacher && !uuid.test(teacher))
  ) {
    finish("invalid", "school-admin");
  }
  const { error } = await client.rpc("upsert_classroom_details", {
    p_classroom: classroom,
    p_division: division,
    p_academic_year: year,
    p_capacity: capacity,
    p_class_teacher: teacher || null,
  });
  finish(error ? "failed" : "saved", "school-admin");
}

export async function markSchoolAttendance(data: FormData) {
  const { client } = await requireRole(["teacher", "admin"], "attendance");
  const classroom = field(data, "classroom");
  const date = field(data, "date");
  const scopeType = field(data, "scopeType") === "period" ? "period" : "daily";
  const subject = scopeType === "period" ? field(data, "subject") : "";
  const period = scopeType === "period" ? Number(field(data, "period")) : 0;
  const reason = field(data, "reason");
  const studentIds = data.getAll("studentId").map(String);

  if (
    !uuid.test(classroom) ||
    !dateRe.test(date) ||
    (scopeType === "period" && (!allAcademicSubjects.includes(subject as AcademicSubject) || !Number.isInteger(period) || period < 1 || period > 10)) ||
    studentIds.length === 0 ||
    studentIds.some(id => !uuid.test(id))
  ) {
    finish("invalid", "attendance");
  }

  const entries = studentIds.map(id => {
    const status = field(data, `status:${id}`) as AttendanceStatus;
    const note = field(data, `note:${id}`).slice(0, 240);
    return { student_id: id, status, note };
  });
  if (entries.some(entry => !attendanceStatuses.includes(entry.status))) {
    finish("invalid", "attendance");
  }

  const { error } = await client.rpc("mark_attendance_bulk", {
    p_classroom: classroom,
    p_date: date,
    p_scope_type: scopeType,
    p_subject: subject,
    p_period: period,
    p_entries: entries,
    p_reason: reason || null,
  });
  finish(error ? "failed" : "saved", "attendance");
}

export async function markSchoolNotificationRead(data: FormData) {
  const { client } = await requireRole(["student", "parent"], "attendance");
  const id = field(data, "notification");
  if (!uuid.test(id)) finish("invalid", "attendance");
  const { error } = await client.rpc("mark_attendance_notification_read", { p_notification: id });
  finish(error ? "failed" : "saved", "attendance");
}

export async function submitSchoolLeave(data: FormData) {
  const { client, profile } = await requireRole(["student", "parent"], "leave");
  const classroom = field(data, "classroom");
  const student = profile.role === "student" ? profile.id : field(data, "student");
  const startDate = field(data, "startDate");
  const endDate = field(data, "endDate");
  const reason = field(data, "reason");
  if (!uuid.test(classroom) || !uuid.test(student) || !dateRe.test(startDate) || !dateRe.test(endDate) || endDate < startDate || reason.length < 3 || reason.length > 500) {
    finish("invalid", "leave");
  }
  const { error } = await client.rpc("submit_leave_request", {
    p_classroom: classroom,
    p_student: student,
    p_start: startDate,
    p_end: endDate,
    p_reason: reason,
  });
  finish(error ? "failed" : "saved", "leave");
}

export async function reviewSchoolLeave(data: FormData) {
  const { client } = await requireRole(["teacher", "admin"], "leave");
  const leaveId = field(data, "leaveId");
  const decision = field(data, "decision");
  const note = field(data, "note").slice(0, 300);
  if (!uuid.test(leaveId) || !["approved", "rejected"].includes(decision)) finish("invalid", "leave");
  const { error } = await client.rpc("review_leave_request", { p_leave: leaveId, p_decision: decision, p_note: note });
  finish(error ? "failed" : "saved", "leave");
}

export async function issueStudentIdentity(data: FormData) {
  const { client } = await requireRole(["admin"], "identity");
  const student = field(data, "student");
  const classroom = field(data, "classroom");
  const division = field(data, "division");
  const stream = field(data, "stream") as Stream;
  const roll = field(data, "roll");
  const academicYear = field(data, "academicYear") || "2026–27";
  const rotate = field(data, "rotate") === "true";
  if (
    !uuid.test(student) ||
    (classroom && !uuid.test(classroom)) ||
    !division ||
    division.length > 20 ||
    !streams.includes(stream) ||
    !roll ||
    roll.length > 24 ||
    !validAcademicYear(academicYear)
  ) {
    finish("invalid", "identity");
  }
  const { error } = await client.rpc("upsert_student_identity", {
    p_student: student,
    p_classroom: classroom || null,
    p_division: division,
    p_stream: stream,
    p_roll: roll,
    p_academic_year: academicYear,
    p_rotate_token: rotate,
  });
  finish(error ? "failed" : "saved", "identity");
}

export async function verifyStudentIdentityToken(token: string) {
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated" || !["teacher", "admin"].includes(identity.profile.role)) {
    return { error: "Authorized staff access required." } as const;
  }
  const clean = token.trim();
  if (!clean || clean.length > 64) return { error: "Enter a valid verification token." } as const;
  const { data, error } = await identity.client.rpc("verify_student_qr", { p_token: clean });
  if (error) return { error: "Verification failed." } as const;
  const match = Array.isArray(data) ? data[0] : data;
  if (!match) return { error: "No active student identity matched this token in your school." } as const;
  return { match } as const;
}

export async function saveEmergencyContact(data: FormData) {
  const { client } = await requireRole(["parent", "admin"], "family");
  const student = field(data, "student");
  const contactName = field(data, "contactName");
  const relationship = field(data, "relationship");
  const phone = field(data, "phone");
  const isPrimary = field(data, "isPrimary") === "on";
  if (!uuid.test(student) || !contactName || contactName.length > 80 || !relationship || relationship.length > 40 || !isValidPhone(phone)) {
    finish("invalid", "family");
  }
  const { error } = await client.rpc("upsert_emergency_contact", {
    p_student: student,
    p_contact_name: contactName,
    p_relationship: relationship,
    p_phone: phone,
    p_is_primary: isPrimary,
  });
  finish(error ? "failed" : "saved", "family");
}

export async function removeEmergencyContact(data: FormData) {
  const { client } = await requireRole(["parent", "admin"], "family");
  const contactId = field(data, "contactId");
  if (!uuid.test(contactId)) finish("invalid", "family");
  const { error } = await client.rpc("delete_emergency_contact", { p_contact_id: contactId });
  finish(error ? "failed" : "saved", "family");
}

export async function publishPtmSlot(data: FormData) {
  const { client, profile } = await requireRole(["teacher", "admin"], "ptm");
  const slotDate = field(data, "slotDate");
  const startTime = field(data, "startTime");
  const endTime = field(data, "endTime");
  const location = field(data, "location") || "School conference room";
  const teacher = profile.role === "admin" ? field(data, "teacher") : profile.id;
  if (!dateRe.test(slotDate) || !timeRe.test(startTime) || !timeRe.test(endTime) || endTime <= startTime || location.length > 80 || (teacher && !uuid.test(teacher))) {
    finish("invalid", "ptm");
  }
  const { error } = await client.rpc("publish_ptm_availability", {
    p_date: slotDate,
    p_start: startTime,
    p_end: endTime,
    p_location: location,
    p_teacher: teacher || null,
  });
  finish(error ? "failed" : "saved", "ptm");
}

export async function requestPtmMeeting(data: FormData) {
  const { client } = await requireRole(["parent"], "ptm");
  const slotId = field(data, "slotId");
  const studentId = field(data, "studentId");
  const topic = field(data, "topic");
  if (!uuid.test(slotId) || !uuid.test(studentId) || topic.length < 2 || topic.length > 200) finish("invalid", "ptm");
  const { error } = await client.rpc("book_ptm_appointment", { p_slot: slotId, p_student: studentId, p_topic: topic });
  finish(error ? "failed" : "saved", "ptm");
}

export async function updatePtmMeeting(data: FormData) {
  const { client } = await requireRole(["teacher", "parent", "admin"], "ptm");
  const appointmentId = field(data, "appointmentId");
  const status = field(data, "status");
  const newDate = field(data, "newDate");
  const newStart = field(data, "newStart");
  const newEnd = field(data, "newEnd");
  if (!uuid.test(appointmentId) || !["approved", "rescheduled", "cancelled"].includes(status)) finish("invalid", "ptm");
  if (status === "rescheduled" && (!dateRe.test(newDate) || !timeRe.test(newStart) || !timeRe.test(newEnd) || newEnd <= newStart)) {
    finish("invalid", "ptm");
  }
  const { error } = await client.rpc("update_ptm_appointment", {
    p_appointment: appointmentId,
    p_status: status,
    p_new_date: status === "rescheduled" ? newDate : null,
    p_new_start: status === "rescheduled" ? newStart : null,
    p_new_end: status === "rescheduled" ? newEnd : null,
  });
  finish(error ? "failed" : "saved", "ptm");
}

export async function savePtmMeetingNote(data: FormData) {
  const { client, profile } = await requireRole(["teacher", "parent", "admin"], "ptm");
  const appointmentId = field(data, "appointmentId");
  const notes = field(data, "notes");
  const visibility = profile.role === "parent" ? "participants" : field(data, "visibility") === "teacher_only" ? "teacher_only" : "participants";
  if (!uuid.test(appointmentId) || !notes || notes.length > 1500) finish("invalid", "ptm");
  const { error } = await client.rpc("save_ptm_note", {
    p_appointment: appointmentId,
    p_notes: notes,
    p_visibility: visibility,
  });
  finish(error ? "failed" : "saved", "ptm");
}

export async function submitSchoolFeedback(data: FormData) {
  const { client } = await requireRole(["student"], "feedback");
  const category = field(data, "category") as FeedbackCategory;
  const message = field(data, "message");
  const subjectArea = field(data, "subjectArea").slice(0, 80);
  const isAnonymous = field(data, "isAnonymous") === "on";
  const isUrgent = field(data, "isUrgent") === "on";
  if (!feedbackCategories.includes(category) || message.length < 5 || message.length > 1200) finish("invalid", "feedback");
  const { error } = await client.rpc("submit_student_feedback", {
    p_category: category,
    p_message: message,
    p_is_anonymous: isAnonymous,
    p_is_urgent: isUrgent,
    p_subject_area: subjectArea,
  });
  finish(error ? "failed" : "saved", "feedback");
}

export async function reviewSchoolFeedback(data: FormData) {
  const { client } = await requireRole(["admin"], "feedback");
  const feedbackId = field(data, "feedbackId");
  const status = field(data, "status");
  const response = field(data, "response").slice(0, 500);
  if (!uuid.test(feedbackId) || !["submitted", "in_review", "resolved", "escalated"].includes(status)) finish("invalid", "feedback");
  const { error } = await client.rpc("review_student_feedback", {
    p_feedback: feedbackId,
    p_status: status,
    p_response: response,
  });
  finish(error ? "failed" : "saved", "feedback");
}
