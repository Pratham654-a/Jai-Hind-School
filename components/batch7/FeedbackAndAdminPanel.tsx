"use client";

import { useState, type FormEvent } from "react";
import { BarChart3, Building2, MessageSquareWarning, ShieldCheck } from "lucide-react";
import type { Teaching } from "../academic-workspace";
import type { Combination } from "@/lib/academic";
import {
  feedbackCategories,
  filterVisibleFeedback,
  isValidThresholds,
  summarizeAttendance,
  type AdminAuditLog,
  type AttendanceRecord,
  type AttendanceThresholds,
  type ClassroomDivision,
  type FeedbackCategory,
  type FeedbackStatus,
  type LeaveRequest,
  type PtmAppointment,
  type StudentFeedbackItem,
} from "@/lib/batch7";
import { grades, type Grade, type Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { batch7Copy } from "@/lib/i18n-batch7";
import { newId, type School } from "@/lib/school";
import { Card, type Update } from "../school-workspace";

export function FeedbackPortalPanel({
  role,
  locale,
  people,
  items,
  updateItems,
  updateAuditLogs,
}: {
  role: Role;
  locale: Locale;
  people: { id: string; name: string }[];
  items: StudentFeedbackItem[];
  updateItems: Update<StudentFeedbackItem[]>;
  updateAuditLogs: Update<AdminAuditLog[]>;
}) {
  const copy = batch7Copy[locale];
  const [category, setCategory] = useState<FeedbackCategory>("academic");
  const [subjectArea, setSubjectArea] = useState("");
  const [message, setMessage] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isUrgent, setIsUrgent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const names = new Map(people.map(p => [p.id, p.name]));
  const visible = filterVisibleFeedback(items, role, "aarav").filter(item => !statusFilter || item.status === statusFilter);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (message.trim().length < 5) {
      setError("Please enter at least 5 characters of feedback.");
      return;
    }
    const urgent = isUrgent || category === "safety_safeguarding";
    const entry: StudentFeedbackItem = {
      id: newId(),
      studentId: isAnonymous ? null : "aarav",
      submitterKey: "aarav",
      category,
      isAnonymous,
      isUrgentSafeguarding: urgent,
      subjectArea: subjectArea.trim(),
      message: message.trim(),
      status: urgent ? "escalated" : "submitted",
      adminResponse: "",
      createdAt: new Date().toISOString(),
    };
    updateItems(cur => [entry, ...cur]);
    if (urgent) {
      updateAuditLogs(cur => [
        {
          id: newId(),
          actor: isAnonymous ? "Anonymous student" : "Aarav Patil",
          action: "safeguarding_report_submitted",
          targetType: "student_feedback",
          summary: `Safeguarding report escalated (${category}, anonymous=${isAnonymous}).`,
          createdAt: new Date().toISOString(),
        },
        ...cur,
      ]);
    }
    setMessage("");
    setSubjectArea("");
    setIsUrgent(false);
    setNotice(urgent ? "Safeguarding report escalated privately to school administrators." : "Feedback submitted.");
  }

  return (
    <Card title={copy.feedbackTitle} icon={<MessageSquareWarning size={20} />}>
      <p className="tutor-privacy">
        Safeguarding &amp; identity protection: anonymous feedback conceals student identity from all staff, and safeguarding concerns are restricted to authorized school administrators.
      </p>

      {role === "student" && (
        <form className="editor-form" onSubmit={submit}>
          <label>
            Category
            <select value={category} onChange={e => setCategory(e.target.value as FeedbackCategory)}>
              {feedbackCategories.map(cat => <option key={cat} value={cat}>{cat.replace("_", " / ")}</option>)}
            </select>
          </label>
          <label>
            Subject / area (optional)
            <input value={subjectArea} onChange={e => setSubjectArea(e.target.value)} maxLength={80} placeholder="e.g. Science lab" />
          </label>
          <label className="wide">
            Feedback details
            <textarea rows={3} value={message} onChange={e => setMessage(e.target.value)} minLength={5} maxLength={1200} required />
          </label>
          <label className="check-label">
            <input type="checkbox" checked={isAnonymous} onChange={e => setIsAnonymous(e.target.checked)} />
            {copy.anonymousToggle}
          </label>
          <label className="check-label">
            <input type="checkbox" checked={isUrgent} onChange={e => setIsUrgent(e.target.checked)} />
            {copy.safeguardingFlag}
          </label>
          <div className="wide">
            <button className="button primary">{copy.submitFeedback}</button>
            {error && <p role="alert">{error}</p>}
            {notice && <p className="feedback" role="status">{notice}</p>}
          </div>
        </form>
      )}

      {role === "admin" && (
        <label className="field-label">
          Filter by status
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All feedback</option>
            <option value="submitted">submitted</option>
            <option value="in_review">in_review</option>
            <option value="escalated">escalated</option>
            <option value="resolved">resolved</option>
          </select>
        </label>
      )}

      {visible.length ? (
        <ul className="assignment-list">
          {visible.map(item => (
            <FeedbackRow
              key={item.id}
              item={item}
              authorLabel={item.isAnonymous ? "Anonymous student" : names.get(item.studentId ?? "") ?? "Student"}
              isAdmin={role === "admin"}
              onReview={(status, response) => {
                updateItems(cur => cur.map(row => (row.id === item.id ? { ...row, status, adminResponse: response } : row)));
                updateAuditLogs(cur => [
                  {
                    id: newId(),
                    actor: "Anjali Deshmukh",
                    action: "review_student_feedback",
                    targetType: "student_feedback",
                    summary: `Updated feedback status to ${status}.`,
                    createdAt: new Date().toISOString(),
                  },
                  ...cur,
                ]);
              }}
            />
          ))}
        </ul>
      ) : (
        <p>No feedback items match this view.</p>
      )}
    </Card>
  );
}

function FeedbackRow({
  item,
  authorLabel,
  isAdmin,
  onReview,
}: {
  item: StudentFeedbackItem;
  authorLabel: string;
  isAdmin: boolean;
  onReview: (status: FeedbackStatus, response: string) => void;
}) {
  const [status, setStatus] = useState<FeedbackStatus>(item.status);
  const [response, setResponse] = useState(item.adminResponse);
  return (
    <li>
      <div className="list-heading">
        <div>
          <h3>{item.category.replace("_", " / ")}{item.subjectArea ? ` · ${item.subjectArea}` : ""}</h3>
          <small>
            {authorLabel} · {item.createdAt.slice(0, 10)}
            {item.isUrgentSafeguarding ? " · SAFEGUARDING PRIORITY" : ""}
          </small>
        </div>
        <span className="status-chip">{item.status}</span>
      </div>
      <p>{item.message}</p>
      {item.adminResponse && <p className="feedback">Administrator response: {item.adminResponse}</p>}
      {isAdmin && (
        <div className="editor-form">
          <label>
            Review status
            <select value={status} onChange={e => setStatus(e.target.value as FeedbackStatus)}>
              <option value="submitted">submitted</option>
              <option value="in_review">in_review</option>
              <option value="escalated">escalated</option>
              <option value="resolved">resolved</option>
            </select>
          </label>
          <label>
            Administrator note
            <input value={response} onChange={e => setResponse(e.target.value)} maxLength={500} />
          </label>
          <div className="wide">
            <button type="button" className="button secondary" onClick={() => onReview(status, response.trim())}>
              Update feedback status
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function AdminOperationsPanel({
  locale,
  school,
  divisions,
  updateDivisions,
  attendanceRecords,
  thresholds,
  updateThresholds,
  leaves,
  appointments,
  feedback,
  combinations,
  teaching,
  auditLogs,
  updateAuditLogs,
}: {
  locale: Locale;
  school: School;
  divisions: ClassroomDivision[];
  updateDivisions: Update<ClassroomDivision[]>;
  attendanceRecords: AttendanceRecord[];
  thresholds: AttendanceThresholds;
  updateThresholds: Update<AttendanceThresholds>;
  leaves: LeaveRequest[];
  appointments: PtmAppointment[];
  feedback: StudentFeedbackItem[];
  combinations: Combination[];
  teaching: Teaching[];
  auditLogs: AdminAuditLog[];
  updateAuditLogs: Update<AdminAuditLog[]>;
}) {
  const copy = batch7Copy[locale];
  const [grade, setGrade] = useState<Grade>(8);
  const [division, setDivision] = useState("B");
  const [capacity, setCapacity] = useState(40);
  const [classTeacher, setClassTeacher] = useState("Meera Kulkarni");
  const [minPct, setMinPct] = useState(thresholds.minimumPercent);
  const [warnPct, setWarnPct] = useState(thresholds.warningPercent);
  const [thresholdMsg, setThresholdMsg] = useState("");
  const [divMsg, setDivMsg] = useState("");

  const overall = summarizeAttendance(attendanceRecords, thresholds);
  const pendingLeavesCount = leaves.filter(l => l.status === "pending").length;
  const pendingPtmCount = appointments.filter(a => a.status === "requested").length;
  const openSafeguarding = feedback.filter(f => f.isUrgentSafeguarding && f.status !== "resolved").length;
  const totalStudents = school.people.filter(p => p.role === "student").length;
  const totalTeachers = school.people.filter(p => p.role === "teacher").length;

  function saveThresholds(event: FormEvent) {
    event.preventDefault();
    if (!isValidThresholds(minPct, warnPct)) {
      setThresholdMsg("Minimum must be 50–95% and warning must be >= minimum up to 98%.");
      return;
    }
    updateThresholds({ minimumPercent: minPct, warningPercent: warnPct });
    updateAuditLogs(cur => [
      {
        id: newId(),
        actor: "Anjali Deshmukh",
        action: "update_attendance_thresholds",
        targetType: "school_settings",
        summary: `Updated thresholds to ${minPct}% min / ${warnPct}% warning.`,
        createdAt: new Date().toISOString(),
      },
      ...cur,
    ]);
    setThresholdMsg("Attendance thresholds updated.");
  }

  function addDivision(event: FormEvent) {
    event.preventDefault();
    if (!division.trim()) return;
    const id = `${grade}-${division.trim().toUpperCase()}`;
    const existing = divisions.some(d => d.id === id);
    if (existing) {
      updateDivisions(cur => cur.map(d => (d.id === id ? { ...d, capacity, classTeacherName: classTeacher } : d)));
    } else {
      updateDivisions(cur => [
        ...cur,
        { id, grade, division: division.trim().toUpperCase(), academicYear: "2026–27", capacity, classTeacherName: classTeacher, enrolledCount: 0 },
      ]);
    }
    updateAuditLogs(cur => [
      {
        id: newId(),
        actor: "Anjali Deshmukh",
        action: "upsert_classroom_division",
        targetType: "classroom_division",
        summary: `Saved Class ${grade} Division ${division.trim().toUpperCase()} (capacity ${capacity}).`,
        createdAt: new Date().toISOString(),
      },
      ...cur,
    ]);
    setDivMsg(`Saved Class ${grade} · Division ${division.trim().toUpperCase()}.`);
  }

  const classRates = divisions.map(div => {
    const rows = attendanceRecords.filter(r => r.classroomId === div.id);
    return { label: `Class ${div.grade}-${div.division}`, summary: summarizeAttendance(rows, thresholds) };
  });

  return (
    <div className="workspace-stack">
      <Card title={copy.adminDashTitle} icon={<Building2 size={20} />}>
        <div className="stat-grid">
          <article className="panel stat"><strong>{divisions.length}</strong><span>{copy.classDivisions}</span></article>
          <article className="panel stat"><strong>{totalStudents} / {totalTeachers}</strong><span>Students / Teachers</span></article>
          <article className="panel stat"><strong>{pendingLeavesCount + pendingPtmCount + openSafeguarding}</strong><span>{copy.pendingApprovals}</span></article>
        </div>
        <ul className="record-list">
          <li><strong>Pending leave approvals</strong><span>{pendingLeavesCount}</span></li>
          <li><strong>Pending PTM requests</strong><span>{pendingPtmCount}</span></li>
          <li><strong>Open safeguarding / escalated feedback</strong><span>{openSafeguarding}</span></li>
          <li><strong>School-wide attendance rate</strong><span>{overall.percentage === null ? copy.noAttendance : `${overall.percentage}%`} ({overall.total} sessions)</span></li>
        </ul>
      </Card>

      <Card title={copy.attendanceAnalytics} icon={<BarChart3 size={20} />}>
        <div className="chart-bars" role="region" aria-label="Attendance percentage by class division">
          {classRates.map(item => (
            <div key={item.label} className="chart-row">
              <div className="list-heading">
                <strong>{item.label}</strong>
                <span>{item.summary.percentage === null ? copy.noAttendance : `${item.summary.percentage}%`} ({item.summary.total} records)</span>
              </div>
              <svg viewBox="0 0 100 6" className="bar-svg" role="img" aria-label={`${item.label} ${item.summary.percentage === null ? copy.noAttendance : `${item.summary.percentage}%`}`}>
                <rect x={0} y={0} width={100} height={6} rx={3} fill="var(--tint)" />
                <rect x={0} y={0} width={item.summary.percentage === null ? 0 : Math.max(4, item.summary.percentage)} height={6} rx={3} fill="var(--primary)" />
              </svg>
            </div>
          ))}
        </div>

        <form className="editor-form" onSubmit={saveThresholds}>
          <label>{copy.minThreshold}<input type="number" min={50} max={95} value={minPct} onChange={e => setMinPct(Number(e.target.value))} required /></label>
          <label>{copy.warnThreshold}<input type="number" min={55} max={98} value={warnPct} onChange={e => setWarnPct(Number(e.target.value))} required /></label>
          <div className="wide">
            <button className="button primary">Save threshold settings</button>
            {thresholdMsg && <p className="feedback" role="status">{thresholdMsg}</p>}
          </div>
        </form>
      </Card>

      <Card title={copy.classDivisions}>
        <form className="editor-form" onSubmit={addDivision}>
          <label>
            Class
            <select value={grade} onChange={e => setGrade(Number(e.target.value) as Grade)}>
              {grades.map(g => <option key={g} value={g}>Class {g}</option>)}
            </select>
          </label>
          <label>Division<input value={division} onChange={e => setDivision(e.target.value)} maxLength={10} required /></label>
          <label>Capacity<input type="number" min={1} max={200} value={capacity} onChange={e => setCapacity(Number(e.target.value))} required /></label>
          <label>Class teacher<input value={classTeacher} onChange={e => setClassTeacher(e.target.value)} maxLength={60} required /></label>
          <div className="wide">
            <button className="button secondary">Save class division</button>
            {divMsg && <p className="feedback" role="status">{divMsg}</p>}
          </div>
        </form>

        <div className="table-scroll" tabIndex={0} role="region" aria-label={copy.enrollmentOverview}>
          <table>
            <caption>{copy.enrollmentOverview}</caption>
            <thead>
              <tr><th scope="col">Class</th><th scope="col">Division</th><th scope="col">Enrolled</th><th scope="col">Capacity</th><th scope="col">Class teacher</th></tr>
            </thead>
            <tbody>
              {divisions.map(d => (
                <tr key={d.id}>
                  <th scope="row">Class {d.grade}</th>
                  <td>{d.division}</td>
                  <td>{d.enrolledCount}</td>
                  <td>{d.capacity}</td>
                  <td>{d.classTeacherName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={copy.teacherAssignments}>
        <ul className="record-list">
          {school.people.filter(p => p.role === "teacher").map(teacher => {
            const assignedCount = teaching.filter(t => combinations.some(c => c.id === t.combinationId)).length;
            return (
              <li key={teacher.id}>
                <div><strong>{teacher.name}</strong><small>Assigned Class {teacher.grade}</small></div>
                <span>{assignedCount} stream subject link(s)</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Sensitive administrative audit log" icon={<ShieldCheck size={20} />}>
        <ul className="record-list">
          {auditLogs.slice(0, 15).map(log => (
            <li key={log.id}>
              <div><strong>{log.action}</strong><small>{log.actor} · {log.summary}</small></div>
              <time>{log.createdAt.slice(0, 10)}</time>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
