"use client";

import { useState, type FormEvent } from "react";
import { CalendarDays, HeartHandshake, PhoneCall, Trash2, Users } from "lucide-react";
import {
  filterVisiblePtmNotes,
  isValidPhone,
  summarizeAttendance,
  type AdminAuditLog,
  type AttendanceRecord,
  type AttendanceThresholds,
  type EmergencyContact,
  type FamilyChild,
  type PtmAppointment,
  type PtmSlot,
} from "@/lib/batch7";
import type { Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { batch7Copy } from "@/lib/i18n-batch7";
import { dateKey, newId } from "@/lib/school";
import { Card, type Update } from "../school-workspace";

export function FamilyAndPtmPanel({
  role,
  locale,
  childrenList,
  activeChildId,
  setActiveChildId,
  attendanceRecords,
  thresholds,
  contacts,
  updateContacts,
  slots,
  updateSlots,
  appointments,
  updateAppointments,
  updateAuditLogs,
}: {
  role: Role;
  locale: Locale;
  childrenList: FamilyChild[];
  activeChildId: string;
  setActiveChildId: Update<string>;
  attendanceRecords: AttendanceRecord[];
  thresholds: AttendanceThresholds;
  contacts: EmergencyContact[];
  updateContacts: Update<EmergencyContact[]>;
  slots: PtmSlot[];
  updateSlots: Update<PtmSlot[]>;
  appointments: PtmAppointment[];
  updateAppointments: Update<PtmAppointment[]>;
  updateAuditLogs: Update<AdminAuditLog[]>;
}) {
  const copy = batch7Copy[locale];
  const isStaff = role === "teacher" || role === "admin";
  const isParent = role === "parent";
  const viewerId = role === "teacher" ? "meera" : role;

  const activeChild = childrenList.find(c => c.id === activeChildId) ?? childrenList[0];
  const childRecords = attendanceRecords.filter(r => r.studentId === activeChild.id);
  const childAttendance = summarizeAttendance(childRecords, thresholds);

  const [contactName, setContactName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [phone, setPhone] = useState("");
  const [isPrimary, setIsPrimary] = useState(true);
  const [contactError, setContactError] = useState("");

  const [slotDate, setSlotDate] = useState(dateKey());
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("11:20");
  const [location, setLocation] = useState("Room 204");
  const [slotNotice, setSlotNotice] = useState("");

  const [selectedSlotId, setSelectedSlotId] = useState(slots.find(s => s.isActive)?.id ?? "");
  const [topic, setTopic] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [bookingNotice, setBookingNotice] = useState("");

  function addEmergencyContact(event: FormEvent) {
    event.preventDefault();
    setContactError("");
    if (!contactName.trim() || !relationship.trim() || !isValidPhone(phone)) {
      setContactError("Enter a valid contact name, relationship, and phone number (7–20 characters).");
      return;
    }
    const next: EmergencyContact = {
      id: newId(),
      studentId: activeChild.id,
      contactName: contactName.trim(),
      relationship: relationship.trim(),
      phone: phone.trim(),
      isPrimary,
    };
    updateContacts(cur => [...cur, next]);
    updateAuditLogs(cur => [
      {
        id: newId(),
        actor: role === "admin" ? "Anjali Deshmukh" : "Neha Patil",
        action: "add_emergency_contact",
        targetType: "student_emergency_contact",
        summary: `Added emergency contact for ${activeChild.name}.`,
        createdAt: new Date().toISOString(),
      },
      ...cur,
    ]);
    setContactName("");
    setRelationship("");
    setPhone("");
  }

  function publishSlot(event: FormEvent) {
    event.preventDefault();
    if (!slotDate || !startTime || !endTime || endTime <= startTime) return;
    const next: PtmSlot = {
      id: newId(),
      teacherId: "meera",
      teacherName: "Meera Kulkarni",
      date: slotDate,
      startTime,
      endTime,
      location: location.trim() || "Room 204",
      isActive: true,
    };
    updateSlots(cur => [...cur, next]);
    setSlotNotice(`Published slot on ${slotDate} (${startTime}–${endTime}).`);
  }

  function bookMeeting(event: FormEvent) {
    event.preventDefault();
    setBookingError("");
    setBookingNotice("");
    const slot = slots.find(s => s.id === selectedSlotId && s.isActive);
    if (!slot) {
      setBookingError("Select an available teacher slot.");
      return;
    }
    if (topic.trim().length < 2) {
      setBookingError("Enter a meeting topic.");
      return;
    }
    const conflict = appointments.some(
      a => a.teacherId === slot.teacherId && a.date === slot.date && a.startTime === slot.startTime && a.status !== "cancelled"
    );
    if (conflict) {
      setBookingError("This time slot is already booked. Choose another slot.");
      return;
    }
    const appt: PtmAppointment = {
      id: newId(),
      slotId: slot.id,
      teacherId: slot.teacherId,
      teacherName: slot.teacherName,
      parentId: "parent",
      studentId: activeChild.id,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      topic: topic.trim(),
      status: "requested",
    };
    updateAppointments(cur => [appt, ...cur]);
    setTopic("");
    setBookingNotice(`Requested meeting for ${activeChild.name} on ${slot.date}.`);
  }

  const visibleAppointments = isParent
    ? appointments.filter(a => a.parentId === "parent" && a.studentId === activeChild.id)
    : appointments;

  const upcomingReminders = visibleAppointments.filter(a => a.status === "approved" || a.status === "rescheduled");

  return (
    <div className="workspace-stack">
      {(isParent || role === "admin") && (
        <Card title={copy.familyTitle} icon={<Users size={20} />}>
          <p className="tutor-privacy">
            Strict parent-student authorization: only verified linked children appear in this family switcher. Switching child isolates attendance, academics, leave, and emergency contacts.
          </p>
          <div className="tab-row" role="group" aria-label={copy.activeChild}>
            {childrenList.map(child => (
              <button
                key={child.id}
                type="button"
                className="button secondary"
                aria-pressed={activeChild.id === child.id}
                onClick={() => setActiveChildId(child.id)}
              >
                {child.name} · Class {child.grade}-{child.division}
              </button>
            ))}
          </div>

          <div className="stat-grid">
            <article className="panel stat">
              <strong>{childAttendance.percentage === null ? copy.noAttendance : `${childAttendance.percentage}%`}</strong>
              <span>{activeChild.name} attendance</span>
            </article>
            <article className="panel stat">
              <strong>{activeChild.academicSummary.averageScore}%</strong>
              <span>Academic average ({activeChild.stream})</span>
            </article>
            <article className="panel stat">
              <strong>{activeChild.academicSummary.completedAssignments}</strong>
              <span>Completed assignments</span>
            </article>
          </div>

          <h3><PhoneCall size={17} aria-hidden="true" style={{ display: "inline", marginRight: 6 }} />{copy.emergencyContacts} · {activeChild.name}</h3>
          <form className="editor-form" onSubmit={addEmergencyContact}>
            <label>Contact name<input value={contactName} onChange={e => setContactName(e.target.value)} maxLength={80} required /></label>
            <label>Relationship<input value={relationship} onChange={e => setRelationship(e.target.value)} maxLength={40} placeholder="Guardian" required /></label>
            <label>Phone<input value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} placeholder="+91 98000 00202" required /></label>
            <label className="check-label"><input type="checkbox" checked={isPrimary} onChange={e => setIsPrimary(e.target.checked)} />Primary contact</label>
            <div className="wide">
              <button className="button primary">{copy.addContact}</button>
              {contactError && <p role="alert">{contactError}</p>}
            </div>
          </form>
          <ul className="record-list">
            {contacts
              .filter(c => c.studentId === activeChild.id)
              .map(contact => (
                <li key={contact.id}>
                  <div>
                    <strong>{contact.contactName} ({contact.relationship})</strong>
                    <small>{contact.phone}{contact.isPrimary ? " · Primary" : ""}</small>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove contact ${contact.contactName}`}
                    onClick={() => updateContacts(cur => cur.filter(c => c.id !== contact.id))}
                  >
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <Card title={copy.ptmTitle} icon={<HeartHandshake size={20} />}>
        {upcomingReminders.length > 0 && (
          <div className="feedback" role="status">
            <strong>In-app reminders:</strong>{" "}
            {upcomingReminders.map(item => `${item.date} ${item.startTime} (${item.topic})`).join(" · ")}
          </div>
        )}

        {isStaff && (
          <form className="editor-form" onSubmit={publishSlot}>
            <label>Slot date<input type="date" value={slotDate} onChange={e => setSlotDate(e.target.value)} required /></label>
            <label>Start time<input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} required /></label>
            <label>End time<input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} required /></label>
            <label>Location<input value={location} onChange={e => setLocation(e.target.value)} maxLength={80} required /></label>
            <div className="wide">
              <button className="button primary">{copy.publishSlot}</button>
              {slotNotice && <p className="feedback" role="status">{slotNotice}</p>}
            </div>
          </form>
        )}

        {isParent && (
          <form className="editor-form" onSubmit={bookMeeting}>
            <label>
              Teacher availability slot
              <select value={selectedSlotId} onChange={e => setSelectedSlotId(e.target.value)} required>
                <option value="">Choose a slot</option>
                {slots.filter(s => s.isActive).map(slot => (
                  <option key={slot.id} value={slot.id}>
                    {slot.date} {slot.startTime}–{slot.endTime} · {slot.teacherName} ({slot.location})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Discussion topic for {activeChild.name}
              <input value={topic} onChange={e => setTopic(e.target.value)} minLength={2} maxLength={200} required />
            </label>
            <div className="wide">
              <button className="button primary">{copy.bookMeeting}</button>
              {bookingError && <p role="alert">{bookingError}</p>}
              {bookingNotice && <p className="feedback" role="status">{bookingNotice}</p>}
            </div>
          </form>
        )}

        <h3><CalendarDays size={17} aria-hidden="true" style={{ display: "inline", marginRight: 6 }} />Meeting calendar</h3>
        {visibleAppointments.length ? (
          <ul className="assignment-list">
            {visibleAppointments.map(appt => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                childName={childrenList.find(c => c.id === appt.studentId)?.name ?? appt.studentId}
                role={role}
                viewerId={viewerId}
                notesTitle={copy.meetingNotes}
                onUpdate={next => updateAppointments(cur => cur.map(a => (a.id === appt.id ? next : a)))}
              />
            ))}
          </ul>
        ) : (
          <p>No meetings scheduled for this selection.</p>
        )}
      </Card>
    </div>
  );
}

function AppointmentCard({
  appointment,
  childName,
  role,
  viewerId,
  notesTitle,
  onUpdate,
}: {
  appointment: PtmAppointment;
  childName: string;
  role: Role;
  viewerId: string;
  notesTitle: string;
  onUpdate: (next: PtmAppointment) => void;
}) {
  const isStaff = role === "teacher" || role === "admin";
  const visibleNote = filterVisiblePtmNotes(appointment, role, viewerId);
  const [noteText, setNoteText] = useState(visibleNote?.notes ?? "");
  const [visibility, setVisibility] = useState<"teacher_only" | "participants">(visibleNote?.visibility ?? "participants");
  const [rescheduleDate, setRescheduleDate] = useState(appointment.date);
  const [rescheduleStart, setRescheduleStart] = useState(appointment.startTime);

  return (
    <li>
      <div className="list-heading">
        <div>
          <h3>{appointment.topic}</h3>
          <small>
            {appointment.date} · {appointment.startTime}–{appointment.endTime} · {appointment.teacherName} · Child: {childName}
          </small>
        </div>
        <span className="status-chip">{appointment.status}</span>
      </div>

      {appointment.status !== "cancelled" && (
        <div className="editor-form">
          <label>
            Reschedule date
            <input type="date" value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)} />
          </label>
          <label>
            Reschedule start time
            <input type="time" value={rescheduleStart} onChange={e => setRescheduleStart(e.target.value)} />
          </label>
          <div className="wide tab-row">
            {isStaff && appointment.status === "requested" && (
              <button type="button" className="button primary" onClick={() => onUpdate({ ...appointment, status: "approved" })}>
                Approve
              </button>
            )}
            <button
              type="button"
              className="button secondary"
              onClick={() => onUpdate({ ...appointment, status: "rescheduled", date: rescheduleDate, startTime: rescheduleStart })}
            >
              Reschedule
            </button>
            <button type="button" className="button secondary" onClick={() => onUpdate({ ...appointment, status: "cancelled" })}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {visibleNote && (
        <p className="example">
          <strong>{notesTitle} ({visibleNote.visibility === "teacher_only" ? "Staff only" : "Participants"}):</strong>{" "}
          {visibleNote.notes}
        </p>
      )}

      <div className="editor-form">
        <label className="wide">
          {notesTitle}
          <textarea rows={2} value={noteText} onChange={e => setNoteText(e.target.value)} maxLength={1500} />
        </label>
        {isStaff && (
          <label>
            Note visibility
            <select value={visibility} onChange={e => setVisibility(e.target.value as "teacher_only" | "participants")}>
              <option value="participants">Teacher &amp; linked parent</option>
              <option value="teacher_only">Teacher &amp; admin only</option>
            </select>
          </label>
        )}
        <div className="wide">
          <button
            type="button"
            className="button secondary"
            disabled={!noteText.trim()}
            onClick={() =>
              onUpdate({
                ...appointment,
                privateNote: {
                  authorId: viewerId,
                  visibility: isStaff ? visibility : "participants",
                  notes: noteText.trim(),
                  updatedAt: new Date().toISOString(),
                },
              })
            }
          >
            Save private note
          </button>
        </div>
      </div>
    </li>
  );
}
