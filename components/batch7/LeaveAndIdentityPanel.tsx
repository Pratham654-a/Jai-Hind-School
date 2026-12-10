"use client";

import { useState, type FormEvent } from "react";
import { BadgeCheck, CalendarPlus, Printer, QrCode, ShieldCheck } from "lucide-react";
import { streams, type Stream } from "@/lib/academic";
import {
  enumerateDateRange,
  verifyDemoQrToken,
  type AdminAuditLog,
  type AttendanceAuditEntry,
  type AttendanceRecord,
  type FamilyChild,
  type LeaveRequest,
  type StudentIdentity,
} from "@/lib/batch7";
import { grades, type Grade, type Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { batch7Copy } from "@/lib/i18n-batch7";
import { encodeQrMatrix } from "@/lib/qr";
import { dateKey, newId, type Person } from "@/lib/school";
import { Card, type Update } from "../school-workspace";

function QrMatrixSvg({ token, label }: { token: string; label: string }) {
  const matrix = encodeQrMatrix(token);
  const size = matrix.length;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size + 2} ${size + 2}`} width={112} height={112} className="qr-box">
      <rect width={size + 2} height={size + 2} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#111827" /> : null))
      )}
    </svg>
  );
}

export function LeaveAndIdentityPanel({
  role,
  locale,
  people,
  childrenList,
  activeChildId,
  leaves,
  updateLeaves,
  records,
  updateRecords,
  updateAuditHistory,
  identities,
  updateIdentities,
  updateAuditLogs,
}: {
  role: Role;
  locale: Locale;
  people: Person[];
  childrenList: FamilyChild[];
  activeChildId: string;
  leaves: LeaveRequest[];
  updateLeaves: Update<LeaveRequest[]>;
  records: AttendanceRecord[];
  updateRecords: Update<AttendanceRecord[]>;
  updateAuditHistory: Update<AttendanceAuditEntry[]>;
  identities: StudentIdentity[];
  updateIdentities: Update<StudentIdentity[]>;
  updateAuditLogs: Update<AdminAuditLog[]>;
}) {
  const copy = batch7Copy[locale];
  const isStaff = role === "teacher" || role === "admin";
  const canApply = role === "student" || role === "parent";
  const targetStudentId = role === "student" ? "aarav" : role === "parent" ? activeChildId : "";

  const [startDate, setStartDate] = useState(dateKey());
  const [endDate, setEndDate] = useState(dateKey());
  const [reason, setReason] = useState("");
  const [leaveError, setLeaveError] = useState("");
  const [leaveNotice, setLeaveNotice] = useState("");

  const [verifyToken, setVerifyToken] = useState("");
  const [verifiedMatch, setVerifiedMatch] = useState<StudentIdentity | null | undefined>(undefined);

  const [editStudent, setEditStudent] = useState(identities[0]?.studentId ?? "aarav");
  const currentId = identities.find(i => i.studentId === editStudent) ?? identities[0];
  const [division, setDivision] = useState(currentId?.division ?? "A");
  const [stream, setStream] = useState<Stream>(currentId?.stream ?? "General");
  const [rollNumber, setRollNumber] = useState(currentId?.rollNumber ?? "08A-01");
  const [idGrade, setIdGrade] = useState<Grade>(currentId?.grade ?? 8);
  const [idNotice, setIdNotice] = useState("");

  const learnerNames = new Map<string, string>([
    ...people.map(p => [p.id, p.name] as const),
    ...childrenList.map(c => [c.id, c.name] as const),
  ]);

  function submitLeave(event: FormEvent) {
    event.preventDefault();
    setLeaveError("");
    setLeaveNotice("");
    const days = enumerateDateRange(startDate, endDate);
    if (!days.length) {
      setLeaveError("Select a valid start and end date (up to 30 days).");
      return;
    }
    if (reason.trim().length < 3) {
      setLeaveError("Provide a reason of at least 3 characters.");
      return;
    }
    const item: LeaveRequest = {
      id: newId(),
      classroomId: targetStudentId === "ananya" ? "11-B" : "8-A",
      studentId: targetStudentId,
      submittedBy: role,
      startDate,
      endDate,
      reason: reason.trim(),
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    updateLeaves(cur => [item, ...cur]);
    setReason("");
    setLeaveNotice("Leave application submitted for review.");
  }

  function decideLeave(leave: LeaveRequest, decision: "approved" | "rejected", note: string) {
    const now = new Date().toISOString();
    updateLeaves(cur =>
      cur.map(item =>
        item.id === leave.id
          ? {
              ...item,
              status: decision,
              reviewedBy: role === "admin" ? "Anjali Deshmukh" : "Meera Kulkarni",
              reviewNote: note.trim(),
            }
          : item
      )
    );

    if (decision === "approved") {
      const days = enumerateDateRange(leave.startDate, leave.endDate);
      const nextRecords = [...records];
      const newAudits: AttendanceAuditEntry[] = [];
      for (const day of days) {
        const idx = nextRecords.findIndex(r => r.studentId === leave.studentId && r.date === day && r.scopeType === "daily");
        if (idx >= 0) {
          const existing = nextRecords[idx];
          if (existing.status !== "excused") {
            newAudits.push({
              id: newId(),
              attendanceId: existing.id,
              studentId: leave.studentId,
              date: day,
              scopeLabel: "Daily (Leave approved)",
              previousStatus: existing.status,
              newStatus: "excused",
              reason: "Approved leave request",
              changedBy: role === "admin" ? "Anjali Deshmukh" : "Meera Kulkarni",
              changedAt: now,
            });
            nextRecords[idx] = { ...existing, status: "excused", note: "Approved leave", updatedAt: now };
          }
        } else {
          nextRecords.push({
            id: newId(),
            classroomId: leave.classroomId,
            studentId: leave.studentId,
            date: day,
            scopeType: "daily",
            subject: "",
            periodNumber: 0,
            status: "excused",
            note: "Approved leave",
            markedBy: role,
            updatedAt: now,
          });
        }
      }
      updateRecords(nextRecords);
      if (newAudits.length) updateAuditHistory(cur => [...newAudits, ...cur]);
    }

    updateAuditLogs(cur => [
      {
        id: newId(),
        actor: role === "admin" ? "Anjali Deshmukh" : "Meera Kulkarni",
        action: `leave_${decision}`,
        targetType: "leave_request",
        summary: `${decision} leave for ${learnerNames.get(leave.studentId) ?? leave.studentId} (${leave.startDate} to ${leave.endDate}).`,
        createdAt: now,
      },
      ...cur,
    ]);
  }

  function saveIdentity(event: FormEvent, rotate = false) {
    event.preventDefault();
    if (!division.trim() || !rollNumber.trim()) return;
    const token = rotate || !currentId ? `jhl_demo_${newId().replace(/-/g, "").slice(0, 12)}` : currentId.opaqueToken;
    updateIdentities(cur =>
      cur.map(item =>
        item.studentId === editStudent
          ? { ...item, grade: idGrade, division: division.trim(), stream, rollNumber: rollNumber.trim(), opaqueToken: token }
          : item
      )
    );
    updateAuditLogs(cur => [
      {
        id: newId(),
        actor: "Anjali Deshmukh",
        action: rotate ? "rotate_student_qr" : "update_student_identity",
        targetType: "student_identity",
        summary: `${rotate ? "Rotated QR token" : "Updated ID"} for ${learnerNames.get(editStudent) ?? editStudent}.`,
        createdAt: new Date().toISOString(),
      },
      ...cur,
    ]);
    setIdNotice(rotate ? "Rotated opaque QR token." : "Digital student ID updated.");
  }

  function verifyQr(event: FormEvent) {
    event.preventDefault();
    const match = verifyDemoQrToken(identities, verifyToken);
    setVerifiedMatch(match);
  }

  const visibleLeaves = targetStudentId ? leaves.filter(l => l.studentId === targetStudentId) : leaves;
  const visibleIdentities = targetStudentId ? identities.filter(i => i.studentId === targetStudentId) : identities;

  return (
    <div className="workspace-stack">
      <Card title={copy.leaveTitle} icon={<CalendarPlus size={20} />}>
        {canApply && (
          <form className="editor-form" onSubmit={submitLeave}>
            <label>
              {copy.startDate}
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} required />
            </label>
            <label>
              {copy.endDate}
              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} required />
            </label>
            <label className="wide">
              {copy.leaveReason}
              <textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} minLength={3} maxLength={500} required />
            </label>
            <div className="wide">
              <button className="button primary">{copy.applyLeave}</button>
              {leaveError && <p role="alert">{leaveError}</p>}
              {leaveNotice && <p className="feedback" role="status">{leaveNotice}</p>}
            </div>
          </form>
        )}

        <h3>{isStaff ? copy.pendingLeaves : copy.leaveHistory}</h3>
        {visibleLeaves.length ? (
          <ul className="assignment-list">
            {visibleLeaves.map(leave => (
              <LeaveItem
                key={leave.id}
                leave={leave}
                studentName={learnerNames.get(leave.studentId) ?? leave.studentId}
                isStaff={isStaff}
                approveLabel={copy.approve}
                rejectLabel={copy.reject}
                onDecide={(decision, note) => decideLeave(leave, decision, note)}
              />
            ))}
          </ul>
        ) : (
          <p>No leave applications recorded.</p>
        )}
      </Card>

      <Card title={copy.idCardTitle} icon={<BadgeCheck size={20} />}>
        <p className="tutor-privacy">{copy.privacyNotice}</p>

        {role === "admin" && (
          <form className="editor-form" onSubmit={e => saveIdentity(e, false)}>
            <label>
              Student profile
              <select
                value={editStudent}
                onChange={e => {
                  const id = e.target.value;
                  setEditStudent(id);
                  const found = identities.find(item => item.studentId === id);
                  if (found) {
                    setDivision(found.division);
                    setStream(found.stream);
                    setRollNumber(found.rollNumber);
                    setIdGrade(found.grade);
                  }
                }}
              >
                {identities.map(id => <option key={id.studentId} value={id.studentId}>{id.studentName}</option>)}
              </select>
            </label>
            <label>
              Class
              <select value={idGrade} onChange={e => setIdGrade(Number(e.target.value) as Grade)}>
                {grades.map(g => <option key={g} value={g}>Class {g}</option>)}
              </select>
            </label>
            <label>Division<input value={division} onChange={e => setDivision(e.target.value)} maxLength={20} required /></label>
            <label>
              Stream
              <select value={stream} onChange={e => setStream(e.target.value as Stream)}>
                {streams.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>Roll number<input value={rollNumber} onChange={e => setRollNumber(e.target.value)} maxLength={24} required /></label>
            <div className="wide tab-row">
              <button className="button primary">Save digital ID</button>
              <button type="button" className="button secondary" onClick={e => saveIdentity(e, true)}>
                Rotate QR token
              </button>
              {idNotice && <span role="status">{idNotice}</span>}
            </div>
          </form>
        )}

        {isStaff && (
          <form className="editor-form" onSubmit={verifyQr}>
            <label className="wide">
              {copy.verifyId}
              <input value={verifyToken} onChange={e => setVerifyToken(e.target.value)} placeholder="Enter opaque token e.g. jhl_demo_8a01_9f4c2b" />
            </label>
            <div className="wide">
              <button className="button secondary"><QrCode size={16} aria-hidden="true" /> {copy.verifyButton}</button>
            </div>
            {verifiedMatch === null && <p className="wide" role="alert">Verification failed: no active student ID matched this opaque token.</p>}
            {verifiedMatch && (
              <p className="wide feedback" role="status">
                <ShieldCheck size={16} aria-hidden="true" style={{ display: "inline", marginRight: 6 }} />
                Verified: <strong>{verifiedMatch.studentName}</strong> · Class {verifiedMatch.grade} {verifiedMatch.division} ·{" "}
                {verifiedMatch.stream} · Roll {verifiedMatch.rollNumber} ({verifiedMatch.schoolName})
              </p>
            )}
          </form>
        )}

        <div className="id-grid">
          {visibleIdentities.map(id => (
            <article key={id.studentId} className="id-card panel">
              <div className="id-card-body">
                <p className="eyebrow">{id.schoolName}</p>
                <h3>{id.studentName}</h3>
                <p>Class {id.grade} · Division {id.division} · {id.stream}</p>
                <p>Roll No: <strong>{id.rollNumber}</strong> · {id.academicYear}</p>
                <small>{copy.opaqueToken}: <code>{id.opaqueToken}</code></small>
              </div>
              <div className="id-card-qr">
                <QrMatrixSvg token={id.opaqueToken} label={`QR verification code for ${id.studentName}`} />
                <button type="button" className="button secondary no-print" onClick={() => window.print()}>
                  <Printer size={15} aria-hidden="true" /> {copy.printId}
                </button>
              </div>
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}

function LeaveItem({
  leave,
  studentName,
  isStaff,
  approveLabel,
  rejectLabel,
  onDecide,
}: {
  leave: LeaveRequest;
  studentName: string;
  isStaff: boolean;
  approveLabel: string;
  rejectLabel: string;
  onDecide: (decision: "approved" | "rejected", note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <li>
      <div className="list-heading">
        <div>
          <h3>{studentName} · {leave.startDate} to {leave.endDate}</h3>
          <p>{leave.reason}</p>
          {leave.reviewNote && <small>Review note: {leave.reviewNote}</small>}
        </div>
        <span className="status-chip">{leave.status}</span>
      </div>
      {isStaff && leave.status === "pending" && (
        <div className="editor-form">
          <label className="wide">
            Decision note
            <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Optional review note" />
          </label>
          <div className="wide tab-row">
            <button type="button" className="button primary" onClick={() => onDecide("approved", note)}>
              {approveLabel}
            </button>
            <button type="button" className="button secondary" onClick={() => onDecide("rejected", note)}>
              {rejectLabel}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
