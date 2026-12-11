"use client";

import { useState, type FormEvent } from "react";
import { Bell, CalendarCheck2, Download, History, ShieldAlert } from "lucide-react";
import { allAcademicSubjects } from "@/lib/academic";
import {
  attendanceStatuses,
  buildAttendanceCsv,
  groupAttendanceByMonth,
  summarizeAttendance,
  type AdminAuditLog,
  type AttendanceAuditEntry,
  type AttendanceNotification,
  type AttendanceRecord,
  type AttendanceScope,
  type AttendanceStatus,
  type AttendanceThresholds,
  type FamilyChild,
} from "@/lib/batch7";
import type { Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { batch7Copy } from "@/lib/i18n-batch7";
import { dateKey, newId, type Person } from "@/lib/school";
import { Card, type Update } from "../school-workspace";

export function AttendancePanel({
  role,
  locale,
  people,
  childrenList,
  activeChildId,
  records,
  updateRecords,
  auditHistory,
  updateAuditHistory,
  notifications,
  updateNotifications,
  thresholds,
  updateAuditLogs,
}: {
  role: Role;
  locale: Locale;
  people: Person[];
  childrenList: FamilyChild[];
  activeChildId: string;
  records: AttendanceRecord[];
  updateRecords: Update<AttendanceRecord[]>;
  auditHistory: AttendanceAuditEntry[];
  updateAuditHistory: Update<AttendanceAuditEntry[]>;
  notifications: AttendanceNotification[];
  updateNotifications: Update<AttendanceNotification[]>;
  thresholds: AttendanceThresholds;
  updateAuditLogs: Update<AdminAuditLog[]>;
}) {
  const copy = batch7Copy[locale];
  const isStaff = role === "teacher" || role === "admin";
  const targetStudentId = role === "student" ? "aarav" : role === "parent" ? activeChildId : "";
  const students = people.filter(p => p.role === "student");
  const allLearners = [
    ...students.map(s => ({ id: s.id, name: s.name, grade: s.grade })),
    ...childrenList
      .filter(c => !students.some(s => s.id === c.id))
      .map(c => ({ id: c.id, name: c.name, grade: c.grade })),
  ];
  const learnerMap = new Map(allLearners.map(l => [l.id, l]));

  const [markDate, setMarkDate] = useState(dateKey());
  const [scopeType, setScopeType] = useState<AttendanceScope>("daily");
  const [subject, setSubject] = useState<string>("Mathematics");
  const [period, setPeriod] = useState<number>(1);
  const [reason, setReason] = useState("");
  const [draftStatus, setDraftStatus] = useState<Record<string, AttendanceStatus>>({});
  const [draftNote, setDraftNote] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const existingForSession = records.filter(
    r =>
      r.date === markDate &&
      r.scopeType === scopeType &&
      (scopeType === "daily" || (r.subject === subject && r.periodNumber === period))
  );

  function statusFor(studentId: string): AttendanceStatus {
    if (draftStatus[studentId]) return draftStatus[studentId];
    return existingForSession.find(r => r.studentId === studentId)?.status ?? "present";
  }

  function noteFor(studentId: string): string {
    if (draftNote[studentId] !== undefined) return draftNote[studentId];
    return existingForSession.find(r => r.studentId === studentId)?.note ?? "";
  }

  function markAllPresent() {
    const next: Record<string, AttendanceStatus> = {};
    for (const learner of allLearners) next[learner.id] = "present";
    setDraftStatus(next);
  }

  function submitAttendance(event: FormEvent) {
    event.preventDefault();
    setError("");
    setFeedback("");

    const hasCorrection = allLearners.some(learner => {
      const existing = existingForSession.find(r => r.studentId === learner.id);
      return existing && existing.status !== statusFor(learner.id);
    });
    if (hasCorrection && !reason.trim()) {
      setError("Enter a correction reason before changing an existing attendance status.");
      return;
    }

    const now = new Date().toISOString();
    const newAudits: AttendanceAuditEntry[] = [];
    const newNotifs: AttendanceNotification[] = [];
    const updatedRecords = [...records];

    for (const learner of allLearners) {
      const nextStatus = statusFor(learner.id);
      const nextNote = noteFor(learner.id).trim();
      const idx = updatedRecords.findIndex(
        r =>
          r.studentId === learner.id &&
          r.date === markDate &&
          r.scopeType === scopeType &&
          (scopeType === "daily" || (r.subject === subject && r.periodNumber === period))
      );

      if (idx >= 0) {
        const prev = updatedRecords[idx];
        if (prev.status !== nextStatus) {
          newAudits.push({
            id: newId(),
            attendanceId: prev.id,
            studentId: learner.id,
            date: markDate,
            scopeLabel: scopeType === "daily" ? "Daily" : `${subject} (P${period})`,
            previousStatus: prev.status,
            newStatus: nextStatus,
            reason: reason.trim(),
            changedBy: role === "admin" ? "Anjali Deshmukh" : "Meera Kulkarni",
            changedAt: now,
          });
        }
        updatedRecords[idx] = { ...prev, status: nextStatus, note: nextNote, updatedAt: now };
        if (nextStatus === "absent" && prev.status !== "absent") {
          newNotifs.push({
            id: newId(),
            studentId: learner.id,
            date: markDate,
            message:
              scopeType === "period"
                ? `Marked absent on ${markDate} for ${subject} (Period ${period}).`
                : `Marked absent on ${markDate} (Daily attendance).`,
            isRead: false,
            createdAt: now,
          });
        }
      } else {
        updatedRecords.push({
          id: newId(),
          classroomId: learner.grade === 11 ? "11-B" : "8-A",
          studentId: learner.id,
          date: markDate,
          scopeType,
          subject: scopeType === "period" ? subject : "",
          periodNumber: scopeType === "period" ? period : 0,
          status: nextStatus,
          note: nextNote,
          markedBy: role,
          updatedAt: now,
        });
        if (nextStatus === "absent") {
          newNotifs.push({
            id: newId(),
            studentId: learner.id,
            date: markDate,
            message:
              scopeType === "period"
                ? `Marked absent on ${markDate} for ${subject} (Period ${period}).`
                : `Marked absent on ${markDate} (Daily attendance).`,
            isRead: false,
            createdAt: now,
          });
        }
      }
    }

    updateRecords(updatedRecords);
    if (newAudits.length) {
      updateAuditHistory(current => [...newAudits, ...current]);
      updateAuditLogs(current => [
        {
          id: newId(),
          actor: role === "admin" ? "Anjali Deshmukh" : "Meera Kulkarni",
          action: "correct_attendance",
          targetType: "attendance_record",
          summary: `Corrected ${newAudits.length} attendance record(s) for ${markDate}.`,
          createdAt: now,
        },
        ...current,
      ]);
    }
    if (newNotifs.length) updateNotifications(current => [...newNotifs, ...current]);
    setReason("");
    setFeedback(`Saved attendance for ${allLearners.length} learners (${markDate}).`);
  }

  function exportCsv() {
    const csv = buildAttendanceCsv(
      records.map(row => ({
        date: row.date,
        studentName: learnerMap.get(row.studentId)?.name ?? row.studentId,
        classroom: row.classroomId,
        scope: row.scopeType,
        subject: row.subject || "Daily",
        period: row.periodNumber || "-",
        status: row.status,
        note: row.note,
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `jai-hind-attendance-${dateKey()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const scopedRecords = targetStudentId ? records.filter(r => r.studentId === targetStudentId) : records;
  const overall = summarizeAttendance(scopedRecords, thresholds);
  const monthly = groupAttendanceByMonth(scopedRecords, thresholds);
  const visibleNotifs = targetStudentId
    ? notifications.filter(n => n.studentId === targetStudentId)
    : notifications;
  const visibleAudits = targetStudentId
    ? auditHistory.filter(a => a.studentId === targetStudentId)
    : auditHistory;

  const bandLabel =
    overall.band === "none" ? copy.noAttendance : overall.band === "below" ? copy.belowThreshold : overall.band === "warning" ? copy.atWarning : copy.onTrack;

  return (
    <div className="workspace-stack">
      <Card title={copy.attendanceTitle} icon={<CalendarCheck2 size={20} />}>
        <div className="list-heading">
          <p>
            {targetStudentId
              ? `${learnerMap.get(targetStudentId)?.name ?? "Learner"} · `
              : "School roster · "}
            Thresholds: minimum {thresholds.minimumPercent}% · warning below {thresholds.warningPercent}%
          </p>
          {isStaff && (
            <button type="button" className="button secondary" onClick={exportCsv}>
              <Download size={16} aria-hidden="true" /> {copy.exportCsv}
            </button>
          )}
        </div>

        <div className="stat-grid">
          <article className="panel stat">
            <strong>{overall.percentage === null ? copy.noAttendance : `${overall.percentage}%`}</strong>
            <span>{bandLabel}</span>
          </article>
          <article className="panel stat">
            <strong>{overall.present + overall.late}</strong>
            <span>{copy.present} / {copy.late} ({overall.late})</span>
          </article>
          <article className="panel stat">
            <strong>{overall.absent}</strong>
            <span>{copy.absent} ({overall.excused} {copy.excused.toLowerCase()})</span>
          </article>
        </div>

        {(overall.band === "below" || overall.band === "warning") && (
          <p className="tutor-privacy" role="status">
            <ShieldAlert size={16} aria-hidden="true" style={{ display: "inline", marginRight: 6 }} />
            Attendance alert: {overall.percentage}% is {overall.band === "below" ? `below the ${thresholds.minimumPercent}% minimum` : `approaching the ${thresholds.warningPercent}% warning threshold`}.
          </p>
        )}
      </Card>

      {isStaff && (
        <Card title="Mark & correct attendance">
          <form className="editor-form" onSubmit={submitAttendance}>
            <label>
              Attendance date
              <input type="date" value={markDate} onChange={e => setMarkDate(e.target.value)} required />
            </label>
            <label>
              Attendance mode
              <select value={scopeType} onChange={e => setScopeType(e.target.value as AttendanceScope)}>
                <option value="daily">{copy.dailyMode}</option>
                <option value="period">{copy.periodMode}</option>
              </select>
            </label>
            {scopeType === "period" && (
              <>
                <label>
                  Subject
                  <select value={subject} onChange={e => setSubject(e.target.value)}>
                    {allAcademicSubjects.map(sub => <option key={sub} value={sub}>{sub}</option>)}
                  </select>
                </label>
                <label>
                  Period
                  <input type="number" min={1} max={10} value={period} onChange={e => setPeriod(Number(e.target.value))} />
                </label>
              </>
            )}
            <label className="wide">
              {copy.correctionReason} (required when modifying saved entries)
              <input value={reason} onChange={e => setReason(e.target.value)} maxLength={240} placeholder="e.g. Updated after late pass" />
            </label>
            <div className="wide tab-row">
              <button type="button" className="button secondary" onClick={markAllPresent}>
                {copy.markAllPresent}
              </button>
            </div>
            <div className="wide workspace-stack">
              {allLearners.map(learner => (
                <div key={learner.id} className="attendance-row">
                  <div>
                    <strong>{learner.name}</strong>
                    <small>Class {learner.grade}</small>
                  </div>
                  <select
                    aria-label={`Attendance status for ${learner.name}`}
                    value={statusFor(learner.id)}
                    onChange={e => setDraftStatus(cur => ({ ...cur, [learner.id]: e.target.value as AttendanceStatus }))}
                  >
                    {attendanceStatuses.map(st => <option key={st} value={st}>{copy[st]}</option>)}
                  </select>
                  <input
                    aria-label={`Attendance note for ${learner.name}`}
                    value={noteFor(learner.id)}
                    onChange={e => setDraftNote(cur => ({ ...cur, [learner.id]: e.target.value }))}
                    placeholder="Optional note"
                    maxLength={240}
                  />
                </div>
              ))}
            </div>
            <div className="wide">
              <button className="button primary">{copy.saveAttendance}</button>
              {error && <p role="alert">{error}</p>}
              {feedback && <p className="feedback" role="status">{feedback}</p>}
            </div>
          </form>
        </Card>
      )}

      <div className="insight-grid">
        <Card title={copy.monthlyReport}>
          {monthly.length ? (
            <ul className="performance-list">
              {monthly.map(item => (
                <li key={item.month}>
                  <div className="list-heading">
                    <strong>{item.month}</strong>
                    <span>{item.summary.percentage ?? copy.noAttendance}{item.summary.percentage !== null && "%"} · {item.summary.present}P / {item.summary.late}L / {item.summary.excused}E / {item.summary.absent}A</span>
                  </div>
                  <meter min={0} max={100} value={item.summary.percentage ?? 0} aria-label={`${item.month} ${item.summary.percentage === null ? copy.noAttendance : `${item.summary.percentage}%`}`} />
                </li>
              ))}
            </ul>
          ) : (
            <p>No monthly attendance records yet.</p>
          )}
        </Card>

        <Card title={copy.annualReport}>
          <p>Academic year 2026–27 cumulative summary ({scopedRecords.length} recorded sessions).</p>
          <ul className="record-list">
            <li><strong>{copy.present}</strong><span>{overall.present}</span></li>
            <li><strong>{copy.late}</strong><span>{overall.late}</span></li>
            <li><strong>{copy.excused}</strong><span>{overall.excused}</span></li>
            <li><strong>{copy.absent}</strong><span>{overall.absent}</span></li>
          </ul>
        </Card>
      </div>

      {(role === "student" || role === "parent") && (
        <Card title={copy.absenceAlerts} icon={<Bell size={20} />}>
          {visibleNotifs.length ? (
            <ul className="record-list">
              {visibleNotifs.map(notif => (
                <li key={notif.id}>
                  <div>
                    <strong>{notif.message}</strong>
                    <small>{notif.date} · {notif.isRead ? "Read" : "Unread"}</small>
                  </div>
                  {!notif.isRead && (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => updateNotifications(cur => cur.map(n => (n.id === notif.id ? { ...n, isRead: true } : n)))}
                    >
                      {copy.markRead}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>No absence notifications.</p>
          )}
        </Card>
      )}

      <Card title={copy.auditHistory} icon={<History size={20} />}>
        {visibleAudits.length ? (
          <ul className="record-list">
            {visibleAudits.map(item => (
              <li key={item.id}>
                <div>
                  <strong>{learnerMap.get(item.studentId)?.name ?? item.studentId}: {item.previousStatus ?? "none"} → {item.newStatus}</strong>
                  <small>{item.date} · {item.scopeLabel} · {item.reason} ({item.changedBy})</small>
                </div>
                <time>{item.changedAt.slice(0, 10)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p>No attendance corrections recorded yet.</p>
        )}
      </Card>
    </div>
  );
}
