"use client";

import { useState } from "react";
import { allAcademicSubjects, streams } from "@/lib/academic";
import {
  attendanceInputForSession,
  attendanceStatuses,
  feedbackCategories,
  groupAttendanceByMonth,
  summarizeAttendance,
  type AttendanceThresholds,
} from "@/lib/batch7";
import { encodeQrMatrix } from "@/lib/qr";
import type { SchoolProfile } from "@/lib/school-auth";
import type { Classroom, Membership, ParentLink } from "./records";
import {
  issueStudentIdentity,
  markSchoolAttendance,
  markSchoolNotificationRead,
  publishPtmSlot,
  removeEmergencyContact,
  requestPtmMeeting,
  reviewSchoolFeedback,
  reviewSchoolLeave,
  saveAttendanceThresholds,
  saveClassroomDetails,
  saveEmergencyContact,
  savePtmMeetingNote,
  submitSchoolFeedback,
  submitSchoolLeave,
  updatePtmMeeting,
  verifyStudentIdentityToken,
} from "./admin-actions";

export type DbAttendance = {
  id: string;
  classroom_id: string;
  student_id: string;
  attendance_date: string;
  scope_type: "daily" | "period";
  subject: string;
  period_number: number;
  status: "present" | "absent" | "late" | "excused";
  note: string;
  updated_at: string;
};

export type DbAttendanceAudit = {
  id: string;
  attendance_id: string;
  student_id: string;
  previous_status: string | null;
  new_status: string;
  reason: string;
  changed_at: string;
};

export type DbNotification = {
  id: string;
  student_id: string;
  attendance_date: string;
  message: string;
  is_read: boolean;
};

export type DbLeave = {
  id: string;
  classroom_id: string;
  student_id: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  review_note: string;
};

export type DbIdentity = {
  student_id: string;
  classroom_id: string | null;
  division: string;
  stream: string;
  roll_number: string;
  academic_year: string;
  opaque_token: string;
  active: boolean;
};

export type DbEmergencyContact = {
  id: string;
  student_id: string;
  contact_name: string;
  relationship: string;
  phone: string;
  is_primary: boolean;
};

export type DbPtmSlot = {
  id: string;
  teacher_id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  location: string;
  is_active: boolean;
};

export type DbPtmAppointment = {
  id: string;
  teacher_id: string;
  parent_id: string;
  student_id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  topic: string;
  status: "requested" | "approved" | "rescheduled" | "cancelled";
};

export type DbPtmNote = {
  appointment_id: string;
  visibility: "teacher_only" | "participants";
  notes: string;
};

export type DbFeedback = {
  id: string;
  student_id: string | null;
  category: string;
  is_anonymous: boolean;
  is_urgent_safeguarding: boolean;
  subject_area: string;
  message: string;
  status: string;
  admin_response: string;
  created_at: string;
};

export type DbClassroomDetail = {
  classroom_id: string;
  division: string;
  academic_year: string;
  capacity: number;
  class_teacher_id: string | null;
};

export type DbAuditLog = {
  id: string;
  action: string;
  target_type: string;
  details: Record<string, unknown>;
  created_at: string;
};

function QrSvg({ token, label }: { token: string; label: string }) {
  const matrix = encodeQrMatrix(token);
  const size = matrix.length;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size + 2} ${size + 2}`}
      width={112}
      height={112}
      className="qr-box"
    >
      <rect width={size + 2} height={size + 2} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#111827" /> : null))
      )}
    </svg>
  );
}

export function SchoolOperations({
  profile,
  schoolName,
  people,
  classrooms,
  memberships,
  links,
  thresholds,
  attendance,
  auditHistory,
  notifications,
  leaves,
  identities,
  contacts,
  ptmSlots,
  ptmAppointments,
  ptmNotes,
  feedback,
  classroomDetails,
  auditLogs,
}: {
  profile: SchoolProfile;
  schoolName: string;
  people: SchoolProfile[];
  classrooms: Classroom[];
  memberships: Membership[];
  links: ParentLink[];
  thresholds: AttendanceThresholds;
  attendance: DbAttendance[];
  auditHistory: DbAttendanceAudit[];
  notifications: DbNotification[];
  leaves: DbLeave[];
  identities: DbIdentity[];
  contacts: DbEmergencyContact[];
  ptmSlots: DbPtmSlot[];
  ptmAppointments: DbPtmAppointment[];
  ptmNotes: DbPtmNote[];
  feedback: DbFeedback[];
  classroomDetails: DbClassroomDetail[];
  auditLogs: DbAuditLog[];
}) {
  const isAdmin = profile.role === "admin";
  const isStaff = isAdmin || profile.role === "teacher";
  const isParent = profile.role === "parent";
  const isStudent = profile.role === "student";
  const names = new Map(people.map(p => [p.id, p.display_name]));
  const students = people.filter(p => p.role === "student");
  const teachers = people.filter(p => p.role === "teacher");

  const linkedStudentIds = isParent ? students.map(s => s.id) : [];
  const [activeChildId, setActiveChildId] = useState(linkedStudentIds[0] ?? "");
  const effectiveChildId = linkedStudentIds.includes(activeChildId) ? activeChildId : linkedStudentIds[0] ?? "";

  const [selectedClass, setSelectedClass] = useState(classrooms[0]?.id ?? "");
  const today = new Date().toISOString().slice(0, 10);
  const [selectedAttendanceDate, setSelectedAttendanceDate] = useState(today);
  const [scopeType, setScopeType] = useState<"daily" | "period">("daily");
  const [attendanceSubject, setAttendanceSubject] = useState<string>(allAcademicSubjects[0]);
  const [attendancePeriod, setAttendancePeriod] = useState(1);
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyState, setVerifyState] = useState<{ error?: string; match?: Record<string, unknown> } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const classStudentIds = memberships
    .filter(m => m.classroom_id === selectedClass && m.role === "student")
    .map(m => m.profile_id);
  const attendanceRecordsForDraft = attendance.map(row => ({
    classroomId: row.classroom_id,
    studentId: row.student_id,
    date: row.attendance_date,
    scopeType: row.scope_type,
    subject: row.subject,
    periodNumber: row.period_number,
    status: row.status,
    note: row.note,
  }));
  const attendanceDraftByStudent = new Map(classStudentIds.map(studentId => [
    studentId,
    attendanceInputForSession(attendanceRecordsForDraft, {
      classroomId: selectedClass,
      studentId,
      date: selectedAttendanceDate,
      scopeType,
      subject: attendanceSubject,
      periodNumber: attendancePeriod,
    }),
  ]));

  const visibleAttendance = isParent && effectiveChildId
    ? attendance.filter(row => row.student_id === effectiveChildId)
    : attendance;

  const overallSummary = summarizeAttendance(visibleAttendance, thresholds);
  const monthlySummary = groupAttendanceByMonth(
    visibleAttendance.map(row => ({
      id: row.id,
      classroomId: row.classroom_id,
      studentId: row.student_id,
      date: row.attendance_date,
      scopeType: row.scope_type,
      subject: row.subject,
      periodNumber: row.period_number,
      status: row.status,
      note: row.note,
      markedBy: "",
      updatedAt: row.updated_at,
    })),
    thresholds
  );

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    if (!verifyInput.trim() || verifying) return;
    setVerifying(true);
    try {
      const res = await verifyStudentIdentityToken(verifyInput);
      setVerifyState(res);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="workspace-stack">
      {isParent && (
        <section className="panel workspace-card" id="family">
          <h2>Parent &amp; family management</h2>
          {students.length ? (
            <>
              <label className="field-label">
                Active child profile
                <select value={effectiveChildId} onChange={e => setActiveChildId(e.target.value)}>
                  {students.map(child => (
                    <option key={child.id} value={child.id}>{child.display_name}</option>
                  ))}
                </select>
              </label>
              <p>Viewing separate academic, attendance, leave, and identity records for <strong>{names.get(effectiveChildId)}</strong>.</p>
            </>
          ) : (
            <p>No children are linked to this parent account yet. Ask your school administrator to link a student.</p>
          )}
          {effectiveChildId && (
            <div className="workspace-stack">
              <h3>Emergency contacts</h3>
              <form className="editor-form" action={saveEmergencyContact}>
                <input type="hidden" name="student" value={effectiveChildId} />
                <label>Contact name<input name="contactName" required maxLength={80} /></label>
                <label>Relationship<input name="relationship" required maxLength={40} placeholder="Mother / Guardian" /></label>
                <label>Phone<input name="phone" required maxLength={20} placeholder="+91 98000 00101" /></label>
                <label className="check-label"><input type="checkbox" name="isPrimary" defaultChecked />Primary emergency contact</label>
                <div className="wide"><button className="button primary">Save emergency contact</button></div>
              </form>
              {contacts.filter(c => c.student_id === effectiveChildId).length ? (
                <ul className="record-list">
                  {contacts.filter(c => c.student_id === effectiveChildId).map(contact => (
                    <li key={contact.id}>
                      <div>
                        <strong>{contact.contact_name} ({contact.relationship})</strong>
                        <small>{contact.phone}{contact.is_primary ? " · Primary" : ""}</small>
                      </div>
                      <form action={removeEmergencyContact}>
                        <input type="hidden" name="contactId" value={contact.id} />
                        <button className="button secondary">Remove</button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No emergency contacts recorded for this child.</p>
              )}
            </div>
          )}
        </section>
      )}

      <section className="panel workspace-card" id="attendance">
        <div className="list-heading">
          <h2>Smart attendance management</h2>
          {isStaff && (
            <a className="button secondary" href="/api/school/attendance/export">
              Export CSV
            </a>
          )}
        </div>
        <p>
          Configured thresholds: minimum <strong>{thresholds.minimumPercent}%</strong> · warning below{" "}
          <strong>{thresholds.warningPercent}%</strong>.
        </p>

        <div className="stat-grid">
          <article className="panel stat">
            <strong>{overallSummary.percentage === null ? "No records" : `${overallSummary.percentage}%`}</strong>
            <span>Attendance rate ({overallSummary.band === "none" ? "No records" : overallSummary.band === "below" ? "Below minimum" : overallSummary.band === "warning" ? "Needs attention" : "On track"})</span>
          </article>
          <article className="panel stat">
            <strong>{overallSummary.present + overallSummary.late}</strong>
            <span>Present / Late ({overallSummary.late} late)</span>
          </article>
          <article className="panel stat">
            <strong>{overallSummary.absent}</strong>
            <span>Absent ({overallSummary.excused} excused)</span>
          </article>
        </div>

        {isStaff && classrooms.length > 0 && (
          <form
            className="editor-form"
            action={markSchoolAttendance}
            key={`${selectedClass}:${selectedAttendanceDate}:${scopeType}:${attendanceSubject}:${attendancePeriod}`}
          >
            <label>
              Classroom
              <select name="classroom" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} required>
                {classrooms.map(room => (
                  <option key={room.id} value={room.id}>Class {room.grade} · {room.name}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                name="date"
                value={selectedAttendanceDate}
                onChange={e => setSelectedAttendanceDate(e.target.value)}
                required
              />
            </label>
            <label>
              Attendance mode
              <select
                name="scopeType"
                value={scopeType}
                onChange={e => setScopeType(e.target.value as "daily" | "period")}
              >
                <option value="daily">Daily attendance</option>
                <option value="period">Subject &amp; period attendance</option>
              </select>
            </label>
            {scopeType === "period" && (
              <>
                <label>
                  Subject
                  <select
                    name="subject"
                    value={attendanceSubject}
                    onChange={e => setAttendanceSubject(e.target.value)}
                    required
                  >
                    {allAcademicSubjects.map(sub => <option key={sub} value={sub}>{sub}</option>)}
                  </select>
                </label>
                <label>
                  Period (1–10)
                  <input
                    type="number"
                    name="period"
                    min={1}
                    max={10}
                    value={attendancePeriod}
                    onChange={e => setAttendancePeriod(Number(e.target.value))}
                    required
                  />
                </label>
              </>
            )}
            <label className="wide">Correction reason (required when modifying an existing entry)<input name="reason" maxLength={240} placeholder="e.g. Verified late arrival note" /></label>
            {classStudentIds.length ? (
              <div className="wide workspace-stack">
                {classStudentIds.map(sid => (
                  <div key={sid} className="attendance-row">
                    <input type="hidden" name="studentId" value={sid} />
                    <strong>{names.get(sid) ?? "Student"}</strong>
                    <select
                      name={`status:${sid}`}
                      aria-label={`Status for ${names.get(sid) ?? sid}`}
                      defaultValue={attendanceDraftByStudent.get(sid)?.status ?? "present"}
                    >
                      {attendanceStatuses.map(st => <option key={st} value={st}>{st}</option>)}
                    </select>
                    <input
                      name={`note:${sid}`}
                      aria-label={`Note for ${names.get(sid) ?? sid}`}
                      defaultValue={attendanceDraftByStudent.get(sid)?.note ?? ""}
                      maxLength={240}
                      placeholder="Optional note"
                    />
                  </div>
                ))}
                <button className="button primary">Save attendance</button>
              </div>
            ) : (
              <p className="wide">No students enrolled in this classroom.</p>
            )}
          </form>
        )}

        {monthlySummary.length > 0 && (
          <div>
            <h3>Monthly summary</h3>
            <ul className="record-list">
              {monthlySummary.map(item => (
                <li key={item.month}>
                  <strong>{item.month}</strong>
                  <span>{item.summary.percentage === null ? "No records" : `${item.summary.percentage}%`} · {item.summary.present}P / {item.summary.late}L / {item.summary.excused}E / {item.summary.absent}A</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(isStudent || isParent) && notifications.length > 0 && (
          <div>
            <h3>In-app absence notifications</h3>
            <ul className="record-list">
              {notifications
                .filter(n => !isParent || n.student_id === effectiveChildId)
                .map(notif => (
                  <li key={notif.id}>
                    <div>
                      <strong>{notif.message}</strong>
                      <small>{notif.attendance_date} · {notif.is_read ? "Read" : "Unread"}</small>
                    </div>
                    {!notif.is_read && (
                      <form action={markSchoolNotificationRead}>
                        <input type="hidden" name="notification" value={notif.id} />
                        <button className="button secondary">Mark as read</button>
                      </form>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        )}

        {auditHistory.length > 0 && (
          <details className="revision">
            <summary>Attendance correction audit history ({auditHistory.length})</summary>
            <ul className="record-list">
              {auditHistory.slice(0, 15).map(entry => (
                <li key={entry.id}>
                  <div>
                    <strong>{names.get(entry.student_id) ?? "Student"}: {entry.previous_status ?? "new"} → {entry.new_status}</strong>
                    <small>{entry.reason}</small>
                  </div>
                  <time>{entry.changed_at.slice(0, 10)}</time>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="panel workspace-card" id="leave">
        <h2>Leave management</h2>
        {(isStudent || (isParent && effectiveChildId)) && classrooms.length > 0 && (
          <form className="editor-form" action={submitSchoolLeave}>
            {isParent && <input type="hidden" name="student" value={effectiveChildId} />}
            <label>
              Classroom
              <select name="classroom" required>
                {classrooms.map(room => (
                  <option key={room.id} value={room.id}>Class {room.grade} · {room.name}</option>
                ))}
              </select>
            </label>
            <label>Start date<input type="date" name="startDate" defaultValue={today} required /></label>
            <label>End date<input type="date" name="endDate" defaultValue={today} required /></label>
            <label className="wide">Reason<textarea name="reason" rows={2} minLength={3} maxLength={500} required /></label>
            <div className="wide"><button className="button primary">Submit leave application</button></div>
          </form>
        )}
        {leaves.length ? (
          <ul className="assignment-list">
            {leaves
              .filter(l => !isParent || !effectiveChildId || l.student_id === effectiveChildId)
              .map(leave => (
                <li key={leave.id}>
                  <div className="list-heading">
                    <div>
                      <h3>{names.get(leave.student_id) ?? "Student"} · {leave.start_date} to {leave.end_date}</h3>
                      <p>{leave.reason}</p>
                      {leave.review_note && <small>Review note: {leave.review_note}</small>}
                    </div>
                    <span className="status-chip">{leave.status}</span>
                  </div>
                  {isStaff && leave.status === "pending" && (
                    <form className="editor-form" action={reviewSchoolLeave}>
                      <input type="hidden" name="leaveId" value={leave.id} />
                      <label className="wide">Decision note<input name="note" maxLength={300} placeholder="Optional review note" /></label>
                      <div className="tab-row wide">
                        <button className="button primary" name="decision" value="approved">Approve &amp; mark excused</button>
                        <button className="button secondary" name="decision" value="rejected">Reject</button>
                      </div>
                    </form>
                  )}
                </li>
              ))}
          </ul>
        ) : (
          <p>No leave applications to display.</p>
        )}
      </section>

      <section className="panel workspace-card" id="identity">
        <h2>Digital student identity</h2>
        <p className="tutor-privacy">Personal phone numbers, emails and addresses are never stored on or exposed via the digital ID or QR token.</p>
        {isAdmin && students.length > 0 && (
          <form className="editor-form" action={issueStudentIdentity}>
            <label>
              Student
              <select name="student" required>
                {students.map(s => <option key={s.id} value={s.id}>{s.display_name}</option>)}
              </select>
            </label>
            <label>
              Classroom
              <select name="classroom">
                <option value="">Unassigned</option>
                {classrooms.map(r => <option key={r.id} value={r.id}>Class {r.grade} · {r.name}</option>)}
              </select>
            </label>
            <label>Division<input name="division" defaultValue="A" maxLength={20} required /></label>
            <label>
              Stream
              <select name="stream" defaultValue="General">
                {streams.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>Roll number<input name="roll" defaultValue="01" maxLength={24} required /></label>
            <label>Academic year<input name="academicYear" defaultValue="2026–27" maxLength={7} required /></label>
            <div className="wide tab-row">
              <button className="button primary" name="rotate" value="false">Issue / update digital ID</button>
              <button className="button secondary" name="rotate" value="true">Rotate QR token</button>
            </div>
          </form>
        )}

        {isStaff && (
          <form className="editor-form" onSubmit={handleVerify}>
            <label className="wide">
              Verify student QR / opaque token
              <input value={verifyInput} onChange={e => setVerifyInput(e.target.value)} maxLength={64} placeholder="Paste opaque token (e.g. jhl_...)" />
            </label>
            <div className="wide">
              <button className="button secondary" disabled={verifying}>{verifying ? "Verifying…" : "Verify identity"}</button>
            </div>
            {verifyState?.error && <p className="wide" role="alert">{verifyState.error}</p>}
            {verifyState?.match && (
              <div className="wide feedback" role="status">
                <strong>Verified: {String(verifyState.match.display_name)}</strong> · Class{" "}
                {String(verifyState.match.grade ?? "-")} {String(verifyState.match.division)} · Stream{" "}
                {String(verifyState.match.stream)} · Roll {String(verifyState.match.roll_number)} ·{" "}
                {String(verifyState.match.school_name)}
              </div>
            )}
          </form>
        )}

        <div className="id-grid">
          {identities
            .filter(id => !isParent || !effectiveChildId || id.student_id === effectiveChildId)
            .map(id => {
              const room = classrooms.find(r => r.id === id.classroom_id);
              return (
                <article key={id.student_id} className="id-card panel">
                  <div className="id-card-body">
                    <p className="eyebrow">{schoolName}</p>
                    <h3>{names.get(id.student_id) ?? "Student"}</h3>
                    <p>Class {room?.grade ?? "—"} · Division {id.division} · {id.stream}</p>
                    <p>Roll No: <strong>{id.roll_number}</strong> · {id.academic_year}</p>
                    <small>Opaque ID: <code>{id.opaque_token}</code></small>
                  </div>
                  <div className="id-card-qr">
                    <QrSvg token={id.opaque_token} label={`Verification QR for ${names.get(id.student_id) ?? "student"}`} />
                    <button type="button" className="button secondary no-print" onClick={() => window.print()}>
                      Print ID card
                    </button>
                  </div>
                </article>
              );
            })}
          {!identities.length && <p>No digital student IDs have been issued yet.</p>}
        </div>
      </section>

      <section className="panel workspace-card" id="ptm">
        <h2>Parent-teacher meeting scheduler</h2>
        {isStaff && (
          <form className="editor-form" action={publishPtmSlot}>
            {isAdmin && teachers.length > 0 && (
              <label>
                Teacher
                <select name="teacher" required>
                  {teachers.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}
                </select>
              </label>
            )}
            <label>Date<input type="date" name="slotDate" defaultValue={today} required /></label>
            <label>Start time<input type="time" name="startTime" defaultValue="10:00" required /></label>
            <label>End time<input type="time" name="endTime" defaultValue="10:20" required /></label>
            <label>Location<input name="location" defaultValue="School conference room" maxLength={80} required /></label>
            <div className="wide"><button className="button primary">Publish availability slot</button></div>
          </form>
        )}

        {isParent && effectiveChildId && ptmSlots.length > 0 && (
          <form className="editor-form" action={requestPtmMeeting}>
            <input type="hidden" name="studentId" value={effectiveChildId} />
            <label>
              Available teacher slot
              <select name="slotId" required>
                {ptmSlots.filter(s => s.is_active).map(slot => (
                  <option key={slot.id} value={slot.id}>
                    {slot.slot_date} {slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)} · {names.get(slot.teacher_id) ?? "Teacher"} ({slot.location})
                  </option>
                ))}
              </select>
            </label>
            <label>Discussion topic<input name="topic" minLength={2} maxLength={200} required placeholder="Academic progress & attendance" /></label>
            <div className="wide"><button className="button primary">Request appointment</button></div>
          </form>
        )}

        {ptmAppointments.length ? (
          <ul className="assignment-list">
            {ptmAppointments.map(appt => {
              const note = ptmNotes.find(n => n.appointment_id === appt.id);
              return (
                <li key={appt.id}>
                  <div className="list-heading">
                    <div>
                      <h3>{appt.topic}</h3>
                      <small>
                        {appt.slot_date} · {appt.start_time.slice(0, 5)}–{appt.end_time.slice(0, 5)} · Teacher: {names.get(appt.teacher_id) ?? "Staff"} · Student:{" "}
                        {names.get(appt.student_id) ?? "Learner"}
                      </small>
                    </div>
                    <span className="status-chip">{appt.status}</span>
                  </div>
                  {(isStaff || isParent) && appt.status !== "cancelled" && (
                    <form className="tab-row" action={updatePtmMeeting}>
                      <input type="hidden" name="appointmentId" value={appt.id} />
                      <label>
                        New date
                        <input type="date" name="newDate" defaultValue={appt.slot_date} required />
                      </label>
                      <label>
                        New start
                        <input type="time" name="newStart" defaultValue={appt.start_time.slice(0, 5)} required />
                      </label>
                      <label>
                        New end
                        <input type="time" name="newEnd" defaultValue={appt.end_time.slice(0, 5)} required />
                      </label>
                      {isStaff && appt.status === "requested" && (
                        <button className="button primary" name="status" value="approved">Approve</button>
                      )}
                      <button className="button secondary" name="status" value="rescheduled">Reschedule</button>
                      <button className="button secondary" name="status" value="cancelled">Cancel</button>
                    </form>
                  )}
                  {note && (
                    <p className="example">
                      <strong>Private note ({note.visibility === "teacher_only" ? "Staff only" : "Participants"}):</strong> {note.notes}
                    </p>
                  )}
                  {(isStaff || isParent) && (
                    <form className="editor-form" action={savePtmMeetingNote}>
                      <input type="hidden" name="appointmentId" value={appt.id} />
                      <label className="wide">Private meeting notes<textarea name="notes" rows={2} maxLength={1500} defaultValue={note?.notes ?? ""} required /></label>
                      {isStaff && (
                        <label>
                          Visibility
                          <select name="visibility" defaultValue={note?.visibility ?? "participants"}>
                            <option value="participants">Teacher &amp; linked parent</option>
                            <option value="teacher_only">Teacher &amp; admin only</option>
                          </select>
                        </label>
                      )}
                      <div className="wide"><button className="button secondary">Save private note</button></div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>No parent-teacher appointments scheduled.</p>
        )}
      </section>

      {(isStudent || isAdmin) && (
        <section className="panel workspace-card" id="feedback">
          <h2>Student feedback &amp; safeguarding portal</h2>
          <p className="tutor-privacy">
            Anonymous submissions conceal student identity from all staff. Safeguarding reports are escalated exclusively to authorized school administrators.
          </p>
          {isStudent && (
            <form className="editor-form" action={submitSchoolFeedback}>
              <label>
                Category
                <select name="category" required>
                  {feedbackCategories.map(cat => <option key={cat} value={cat}>{cat.replace("_", " / ")}</option>)}
                </select>
              </label>
              <label>Subject or area (optional)<input name="subjectArea" maxLength={80} placeholder="e.g. Science lab / Transport" /></label>
              <label className="wide">Message<textarea name="message" rows={3} minLength={5} maxLength={1200} required /></label>
              <label className="check-label"><input type="checkbox" name="isAnonymous" />Submit anonymously</label>
              <label className="check-label"><input type="checkbox" name="isUrgent" />Urgent safeguarding / safety concern</label>
              <div className="wide"><button className="button primary">Submit feedback</button></div>
            </form>
          )}
          {feedback.length ? (
            <ul className="assignment-list">
              {feedback.map(item => (
                <li key={item.id}>
                  <div className="list-heading">
                    <div>
                      <h3>
                        {item.category.replace("_", " / ")}
                        {item.subject_area ? ` · ${item.subject_area}` : ""}
                      </h3>
                      <small>
                        {item.is_anonymous ? "Anonymous student" : names.get(item.student_id ?? "") ?? "Student"} ·{" "}
                        {item.created_at.slice(0, 10)}
                        {item.is_urgent_safeguarding ? " · SAFEGUARDING PRIORITY" : ""}
                      </small>
                    </div>
                    <span className="status-chip">{item.status}</span>
                  </div>
                  <p>{item.message}</p>
                  {item.admin_response && <p className="feedback">Administrator response: {item.admin_response}</p>}
                  {isAdmin && (
                    <form className="editor-form" action={reviewSchoolFeedback}>
                      <input type="hidden" name="feedbackId" value={item.id} />
                      <label>
                        Status
                        <select name="status" defaultValue={item.status}>
                          <option value="submitted">submitted</option>
                          <option value="in_review">in_review</option>
                          <option value="escalated">escalated</option>
                          <option value="resolved">resolved</option>
                        </select>
                      </label>
                      <label>Response<input name="response" maxLength={500} defaultValue={item.admin_response} /></label>
                      <div className="wide"><button className="button secondary">Update feedback status</button></div>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>No feedback records visible to this account.</p>
          )}
        </section>
      )}

      {isAdmin && (
        <section className="panel workspace-card" id="school-admin">
          <h2>School administration dashboard</h2>
          <div className="stat-grid">
            <article className="panel stat"><strong>{classrooms.length}</strong><span>Active classes &amp; divisions</span></article>
            <article className="panel stat"><strong>{students.length}</strong><span>Enrolled students ({links.length} parent links)</span></article>
            <article className="panel stat"><strong>{leaves.filter(l => l.status === "pending").length + ptmAppointments.filter(a => a.status === "requested").length}</strong><span>Pending approvals</span></article>
          </div>

          <h3>Attendance threshold configuration</h3>
          <form className="editor-form" action={saveAttendanceThresholds}>
            <label>Minimum required (%)<input type="number" name="minThreshold" min={50} max={95} defaultValue={thresholds.minimumPercent} required /></label>
            <label>Warning alert (%)<input type="number" name="warnThreshold" min={55} max={98} defaultValue={thresholds.warningPercent} required /></label>
            <div className="wide"><button className="button primary">Save threshold settings</button></div>
          </form>

          <h3>Class &amp; division management</h3>
          {classrooms.length > 0 && (
            <form className="editor-form" action={saveClassroomDetails}>
              <label>
                Classroom
                <select name="classroom" required>
                  {classrooms.map(r => <option key={r.id} value={r.id}>Class {r.grade} · {r.name}</option>)}
                </select>
              </label>
              <label>Division<input name="division" defaultValue="A" maxLength={20} required /></label>
              <label>Capacity<input type="number" name="capacity" min={1} max={200} defaultValue={40} required /></label>
              <label>
                Class teacher
                <select name="classTeacher">
                  <option value="">Unassigned</option>
                  {teachers.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}
                </select>
              </label>
              <div className="wide"><button className="button secondary">Save division details</button></div>
            </form>
          )}

          {classrooms.length > 0 && (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Enrollment and division overview">
              <table>
                <caption>Enrollment and division overview</caption>
                <thead>
                  <tr><th scope="col">Class</th><th scope="col">Division</th><th scope="col">Enrolled</th><th scope="col">Capacity</th><th scope="col">Class teacher</th></tr>
                </thead>
                <tbody>
                  {classrooms.map(room => {
                    const detail = classroomDetails.find(d => d.classroom_id === room.id);
                    const enrolled = memberships.filter(m => m.classroom_id === room.id && m.role === "student").length;
                    return (
                      <tr key={room.id}>
                        <th scope="row">Class {room.grade} · {room.name}</th>
                        <td>{detail?.division ?? "A"}</td>
                        <td>{enrolled}</td>
                        <td>{detail?.capacity ?? 40}</td>
                        <td>{detail?.class_teacher_id ? names.get(detail.class_teacher_id) ?? "Assigned" : "Unassigned"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {auditLogs.length > 0 && (
            <details className="revision">
              <summary>Sensitive administrative audit log ({auditLogs.length})</summary>
              <ul className="record-list">
                {auditLogs.map(log => (
                  <li key={log.id}>
                    <div><strong>{log.action}</strong><small>{log.target_type} · {JSON.stringify(log.details)}</small></div>
                    <time>{log.created_at.slice(0, 16).replace("T", " ")}</time>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
