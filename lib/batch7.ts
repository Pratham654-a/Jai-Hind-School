import type { AcademicSubject, Stream } from "./academic";
import type { Grade } from "./catalog";

export const attendanceStatuses = ["present", "absent", "late", "excused"] as const;
export type AttendanceStatus = typeof attendanceStatuses[number];

export type AttendanceScope = "daily" | "period";

export function attendanceInputForSession(
  records: Pick<AttendanceRecord, "classroomId" | "studentId" | "date" | "scopeType" | "subject" | "periodNumber" | "status" | "note">[],
  session: {
    classroomId: string;
    studentId: string;
    date: string;
    scopeType: AttendanceScope;
    subject: string;
    periodNumber: number;
  }
): { status: AttendanceStatus; note: string } {
  const record = records.find(row =>
    row.classroomId === session.classroomId &&
    row.studentId === session.studentId &&
    row.date === session.date &&
    row.scopeType === session.scopeType &&
    (session.scopeType === "daily" || (row.subject === session.subject && row.periodNumber === session.periodNumber))
  );
  return { status: record?.status ?? "present", note: record?.note ?? "" };
}

export type AttendanceRecord = {
  id: string;
  classroomId: string;
  studentId: string;
  date: string;
  scopeType: AttendanceScope;
  subject: string;
  periodNumber: number;
  status: AttendanceStatus;
  note: string;
  markedBy: string;
  updatedAt: string;
};

export type AttendanceAuditEntry = {
  id: string;
  attendanceId: string;
  studentId: string;
  date: string;
  scopeLabel: string;
  previousStatus: AttendanceStatus | null;
  newStatus: AttendanceStatus;
  reason: string;
  changedBy: string;
  changedAt: string;
};

export type AttendanceNotification = {
  id: string;
  studentId: string;
  date: string;
  message: string;
  isRead: boolean;
  createdAt: string;
};

export type AttendanceThresholds = {
  minimumPercent: number;
  warningPercent: number;
};

export type LeaveStatus = "pending" | "approved" | "rejected";

export type LeaveRequest = {
  id: string;
  classroomId: string;
  studentId: string;
  submittedBy: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
};

export type StudentIdentity = {
  studentId: string;
  studentName: string;
  grade: Grade;
  division: string;
  stream: Stream;
  rollNumber: string;
  academicYear: string;
  schoolName: string;
  opaqueToken: string;
  active: boolean;
};

export type EmergencyContact = {
  id: string;
  studentId: string;
  contactName: string;
  relationship: string;
  phone: string;
  isPrimary: boolean;
};

export type FamilyChild = {
  id: string;
  name: string;
  grade: Grade;
  division: string;
  stream: Stream;
  rollNumber: string;
  classroomId: string;
  subjects: AcademicSubject[];
  academicSummary: { completedAssignments: number; averageScore: number };
};

export type PtmSlot = {
  id: string;
  teacherId: string;
  teacherName: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  isActive: boolean;
};

export type PtmStatus = "requested" | "approved" | "rescheduled" | "cancelled";

export type PtmAppointment = {
  id: string;
  slotId?: string;
  teacherId: string;
  teacherName: string;
  parentId: string;
  studentId: string;
  date: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: PtmStatus;
  privateNote?: {
    authorId: string;
    visibility: "teacher_only" | "participants";
    notes: string;
    updatedAt: string;
  };
};

export const feedbackCategories = [
  "academic",
  "facilities",
  "safety_safeguarding",
  "wellbeing",
  "general",
] as const;
export type FeedbackCategory = typeof feedbackCategories[number];
export type FeedbackStatus = "submitted" | "in_review" | "resolved" | "escalated";

export type StudentFeedbackItem = {
  id: string;
  studentId: string | null;
  submitterKey: string;
  category: FeedbackCategory;
  isAnonymous: boolean;
  isUrgentSafeguarding: boolean;
  subjectArea: string;
  message: string;
  status: FeedbackStatus;
  adminResponse: string;
  createdAt: string;
};

export type ClassroomDivision = {
  id: string;
  grade: Grade;
  division: string;
  academicYear: string;
  capacity: number;
  classTeacherName: string;
  enrolledCount: number;
};

export type AdminAuditLog = {
  id: string;
  actor: string;
  action: string;
  targetType: string;
  summary: string;
  createdAt: string;
};

export type AttendanceSummary = {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  effectivePresent: number;
  percentage: number | null;
  band: "below" | "warning" | "ok" | "none";
};

export function summarizeAttendance(
  records: Pick<AttendanceRecord, "status">[],
  thresholds: AttendanceThresholds = { minimumPercent: 75, warningPercent: 80 }
): AttendanceSummary {
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;
  for (const r of records) {
    if (r.status === "present") present++;
    else if (r.status === "absent") absent++;
    else if (r.status === "late") late++;
    else if (r.status === "excused") excused++;
  }
  const total = records.length;
  // Standard school policy: present, late, and approved excused leave count toward attendance percentage
  const effectivePresent = present + late + excused;
  const percentage = total === 0 ? null : Math.round((effectivePresent / total) * 1000) / 10;
  const band = percentage === null
    ? "none"
    : percentage < thresholds.minimumPercent
      ? "below"
      : percentage < thresholds.warningPercent
        ? "warning"
        : "ok";
  return { total, present, absent, late, excused, effectivePresent, percentage, band };
}

export function groupAttendanceByMonth(
  records: AttendanceRecord[],
  thresholds: AttendanceThresholds
): Array<{ month: string; summary: AttendanceSummary }> {
  const map = new Map<string, AttendanceRecord[]>();
  for (const row of records) {
    const month = row.date.slice(0, 7);
    const list = map.get(month);
    if (list) list.push(row);
    else map.set(month, [row]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, rows]) => ({ month, summary: summarizeAttendance(rows, thresholds) }));
}

export function enumerateDateRange(startDate: string, endDate: string, maxDays = 31): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const days: string[] = [];
  for (let i = 0; i < maxDays; i++) {
    const current = new Date(start);
    current.setUTCDate(start.getUTCDate() + i);
    if (current > end) break;
    days.push(current.toISOString().slice(0, 10));
  }
  return days;
}

export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  // Defuse spreadsheet formula injection (=, +, -, @, tab, leading carriage return)
  const safe = /^[=+\-@\t]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildAttendanceCsv(
  rows: Array<{
    date: string;
    studentName: string;
    classroom: string;
    scope: string;
    subject: string;
    period: number | string;
    status: string;
    note: string;
  }>
): string {
  const header = ["Date", "Student", "Classroom", "Scope", "Subject", "Period", "Status", "Note"]
    .map(sanitizeCsvCell)
    .join(",");
  const lines = rows.map(row =>
    [row.date, row.studentName, row.classroom, row.scope, row.subject, row.period, row.status, row.note]
      .map(sanitizeCsvCell)
      .join(",")
  );
  return [header, ...lines].join("\r\n");
}

export function isValidPhone(phone: string): boolean {
  return /^[0-9+\-\s()]{7,20}$/.test(phone.trim());
}

export function isValidThresholds(min: number, warn: number): boolean {
  return Number.isInteger(min) && Number.isInteger(warn) && min >= 50 && min <= 95 && warn >= min && warn <= 98;
}

export function verifyDemoQrToken(
  identities: StudentIdentity[],
  token: string
): StudentIdentity | null {
  const clean = token.trim();
  if (!clean) return null;
  const found = identities.find(item => item.active && item.opaqueToken === clean);
  return found ?? null;
}

export function filterVisibleFeedback(
  items: StudentFeedbackItem[],
  role: "student" | "teacher" | "parent" | "admin",
  viewerId: string
): StudentFeedbackItem[] {
  if (role === "admin") {
    return items.map(item => (item.isAnonymous ? { ...item, studentId: null } : item));
  }
  if (role === "student") {
    return items.filter(item => item.submitterKey === viewerId);
  }
  return [];
}

export function filterVisiblePtmNotes(
  appointment: PtmAppointment,
  role: "student" | "teacher" | "parent" | "admin",
  viewerId: string
) {
  const note = appointment.privateNote;
  if (!note) return null;
  if (role === "admin") return note;
  if (role === "teacher" && appointment.teacherId === viewerId) return note;
  if (role === "parent" && appointment.parentId === viewerId && note.visibility === "participants") return note;
  return null;
}

// ---------------------------------------------------------------------------
// Fictional demonstration seed records (no real student data)
// ---------------------------------------------------------------------------
export const demoFamilyChildren: FamilyChild[] = [
  {
    id: "aarav",
    name: "Aarav Patil",
    grade: 8,
    division: "A",
    stream: "General",
    rollNumber: "08A-01",
    classroomId: "8-A",
    subjects: ["Mathematics", "Science", "English", "Social Studies", "Marathi", "Hindi"],
    academicSummary: { completedAssignments: 3, averageScore: 86 },
  },
  {
    id: "ananya",
    name: "Ananya Patil",
    grade: 11,
    division: "B",
    stream: "Science",
    rollNumber: "11S-14",
    classroomId: "11-B",
    subjects: ["Physics", "Chemistry", "Mathematics", "Computer Science", "English", "Marathi"],
    academicSummary: { completedAssignments: 4, averageScore: 91 },
  },
];

export const demoAttendanceRecords: AttendanceRecord[] = [
  { id: "att-1", classroomId: "8-A", studentId: "aarav", date: "2026-12-04", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-04T09:05:00Z" },
  { id: "att-2", classroomId: "8-A", studentId: "aarav", date: "2026-12-05", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-05T09:05:00Z" },
  { id: "att-3", classroomId: "8-A", studentId: "aarav", date: "2026-12-08", scopeType: "daily", subject: "", periodNumber: 0, status: "late", note: "Bus delay", markedBy: "meera", updatedAt: "2026-12-08T09:15:00Z" },
  { id: "att-4", classroomId: "8-A", studentId: "aarav", date: "2026-12-09", scopeType: "daily", subject: "", periodNumber: 0, status: "absent", note: "", markedBy: "meera", updatedAt: "2026-12-09T09:10:00Z" },
  { id: "att-5", classroomId: "8-A", studentId: "aarav", date: "2026-12-10", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-10T09:05:00Z" },
  { id: "att-6", classroomId: "8-A", studentId: "sana", date: "2026-12-08", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-08T09:05:00Z" },
  { id: "att-7", classroomId: "8-A", studentId: "sana", date: "2026-12-09", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-09T09:05:00Z" },
  { id: "att-8", classroomId: "8-A", studentId: "sana", date: "2026-12-10", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-10T09:05:00Z" },
  { id: "att-9", classroomId: "8-A", studentId: "vihaan", date: "2026-12-08", scopeType: "daily", subject: "", periodNumber: 0, status: "absent", note: "", markedBy: "meera", updatedAt: "2026-12-08T09:05:00Z" },
  { id: "att-10", classroomId: "8-A", studentId: "vihaan", date: "2026-12-09", scopeType: "daily", subject: "", periodNumber: 0, status: "absent", note: "", markedBy: "meera", updatedAt: "2026-12-09T09:05:00Z" },
  { id: "att-11", classroomId: "8-A", studentId: "vihaan", date: "2026-12-10", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-10T09:05:00Z" },
  { id: "att-12", classroomId: "11-B", studentId: "ananya", date: "2026-12-08", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-08T09:05:00Z" },
  { id: "att-13", classroomId: "11-B", studentId: "ananya", date: "2026-12-09", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-09T09:05:00Z" },
  { id: "att-14", classroomId: "11-B", studentId: "ananya", date: "2026-12-10", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "2026-12-10T09:05:00Z" },
];

export const demoAttendanceNotifications: AttendanceNotification[] = [
  {
    id: "notif-att-1",
    studentId: "aarav",
    date: "2026-12-09",
    message: "Marked absent on 2026-12-09 (Daily attendance).",
    isRead: false,
    createdAt: "2026-12-09T09:10:00Z",
  },
];

export const demoLeaveRequests: LeaveRequest[] = [
  {
    id: "leave-1",
    classroomId: "8-A",
    studentId: "aarav",
    submittedBy: "parent",
    startDate: "2026-12-16",
    endDate: "2026-12-17",
    reason: "Family function in Pune (fictional leave request).",
    status: "pending",
    createdAt: "2026-12-10T08:00:00Z",
  },
];

export const demoStudentIdentities: StudentIdentity[] = [
  {
    studentId: "aarav",
    studentName: "Aarav Patil",
    grade: 8,
    division: "A",
    stream: "General",
    rollNumber: "08A-01",
    academicYear: "2026–27",
    schoolName: "Jai Hind Model High School (Demo)",
    opaqueToken: "jhl_demo_8a01_9f4c2b",
    active: true,
  },
  {
    studentId: "sana",
    studentName: "Sana Shaikh",
    grade: 8,
    division: "A",
    stream: "General",
    rollNumber: "08A-02",
    academicYear: "2026–27",
    schoolName: "Jai Hind Model High School (Demo)",
    opaqueToken: "jhl_demo_8a02_7d3e1a",
    active: true,
  },
  {
    studentId: "vihaan",
    studentName: "Vihaan Jadhav",
    grade: 8,
    division: "A",
    stream: "General",
    rollNumber: "08A-03",
    academicYear: "2026–27",
    schoolName: "Jai Hind Model High School (Demo)",
    opaqueToken: "jhl_demo_8a03_4c8b6e",
    active: true,
  },
  {
    studentId: "ananya",
    studentName: "Ananya Patil",
    grade: 11,
    division: "B",
    stream: "Science",
    rollNumber: "11S-14",
    academicYear: "2026–27",
    schoolName: "Jai Hind Model High School (Demo)",
    opaqueToken: "jhl_demo_11b14_5a9d0f",
    active: true,
  },
];

export const demoEmergencyContacts: EmergencyContact[] = [
  { id: "ec-1", studentId: "aarav", contactName: "Neha Patil", relationship: "Mother", phone: "+91 98000 00101", isPrimary: true },
  { id: "ec-2", studentId: "ananya", contactName: "Neha Patil", relationship: "Mother", phone: "+91 98000 00101", isPrimary: true },
];

export const demoPtmSlots: PtmSlot[] = [
  { id: "slot-1", teacherId: "meera", teacherName: "Meera Kulkarni", date: "2026-12-19", startTime: "10:00", endTime: "10:20", location: "Room 204", isActive: true },
  { id: "slot-2", teacherId: "meera", teacherName: "Meera Kulkarni", date: "2026-12-19", startTime: "10:30", endTime: "10:50", location: "Room 204", isActive: true },
];

export const demoPtmAppointments: PtmAppointment[] = [
  {
    id: "appt-1",
    slotId: "slot-1",
    teacherId: "meera",
    teacherName: "Meera Kulkarni",
    parentId: "parent",
    studentId: "aarav",
    date: "2026-12-19",
    startTime: "10:00",
    endTime: "10:20",
    topic: "Mathematics linear equations progress",
    status: "approved",
    privateNote: {
      authorId: "meera",
      visibility: "participants",
      notes: "Consistent effort in class; focus on balancing equations.",
      updatedAt: "2026-12-10T10:00:00Z",
    },
  },
];

export const demoFeedbackItems: StudentFeedbackItem[] = [
  {
    id: "fb-1",
    studentId: "aarav",
    submitterKey: "aarav",
    category: "academic",
    isAnonymous: false,
    isUrgentSafeguarding: false,
    subjectArea: "Mathematics",
    message: "More worked examples for word problems would help before unit tests.",
    status: "in_review",
    adminResponse: "Shared with the Class 8 Mathematics faculty.",
    createdAt: "2026-12-08T11:00:00Z",
  },
];

export const demoClassDivisions: ClassroomDivision[] = [
  { id: "8-A", grade: 8, division: "A", academicYear: "2026–27", capacity: 40, classTeacherName: "Meera Kulkarni", enrolledCount: 3 },
  { id: "11-B", grade: 11, division: "B", academicYear: "2026–27", capacity: 45, classTeacherName: "Meera Kulkarni", enrolledCount: 1 },
];

export const demoAuditLogs: AdminAuditLog[] = [
  {
    id: "audit-seed-1",
    actor: "Anjali Deshmukh",
    action: "update_attendance_thresholds",
    targetType: "school_settings",
    summary: "Configured 75% minimum attendance and 80% warning alert.",
    createdAt: "2026-12-01T09:00:00Z",
  },
];
