"use client";

import {
  demoAttendanceNotifications,
  demoAttendanceRecords,
  demoAuditLogs,
  demoClassDivisions,
  demoEmergencyContacts,
  demoFamilyChildren,
  demoFeedbackItems,
  demoLeaveRequests,
  demoPtmAppointments,
  demoPtmSlots,
  demoStudentIdentities,
  type AdminAuditLog,
  type AttendanceAuditEntry,
  type AttendanceNotification,
  type AttendanceRecord,
  type AttendanceThresholds,
  type ClassroomDivision,
  type EmergencyContact,
  type LeaveRequest,
  type PtmAppointment,
  type PtmSlot,
  type StudentFeedbackItem,
  type StudentIdentity,
} from "@/lib/batch7";
import type { Combination } from "@/lib/academic";
import type { Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import type { School } from "@/lib/school";
import type { Teaching } from "../academic-workspace";
import { useDemoStore } from "../use-demo-store";
import { AttendancePanel } from "./AttendancePanel";
import { FamilyAndPtmPanel } from "./FamilyAndPtmPanel";
import { AdminOperationsPanel, FeedbackPortalPanel } from "./FeedbackAndAdminPanel";
import { LeaveAndIdentityPanel } from "./LeaveAndIdentityPanel";

export type Batch7View = "attendance" | "leave" | "family" | "feedback" | "adminOps";

export function Batch7Workspace({
  view,
  role,
  locale,
  school,
  combinations,
  teaching,
}: {
  view: Batch7View;
  role: Role;
  locale: Locale;
  school: School;
  combinations: Combination[];
  teaching: Teaching[];
}) {
  const [records, setRecords] = useDemoStore<AttendanceRecord[]>("b7-attendance", demoAttendanceRecords);
  const [auditHistory, setAuditHistory] = useDemoStore<AttendanceAuditEntry[]>("b7-attendance-audit", []);
  const [notifications, setNotifications] = useDemoStore<AttendanceNotification[]>("b7-attendance-notifs", demoAttendanceNotifications);
  const [thresholds, setThresholds] = useDemoStore<AttendanceThresholds>("b7-thresholds", { minimumPercent: 75, warningPercent: 80 });
  const [leaves, setLeaves] = useDemoStore<LeaveRequest[]>("b7-leaves", demoLeaveRequests);
  const [identities, setIdentities] = useDemoStore<StudentIdentity[]>("b7-identities", demoStudentIdentities);
  const [activeChildId, setActiveChildId] = useDemoStore<string>("b7-active-child", demoFamilyChildren[0].id);
  const [contacts, setContacts] = useDemoStore<EmergencyContact[]>("b7-contacts", demoEmergencyContacts);
  const [ptmSlots, setPtmSlots] = useDemoStore<PtmSlot[]>("b7-ptm-slots", demoPtmSlots);
  const [ptmAppointments, setPtmAppointments] = useDemoStore<PtmAppointment[]>("b7-ptm-appts", demoPtmAppointments);
  const [feedback, setFeedback] = useDemoStore<StudentFeedbackItem[]>("b7-feedback", demoFeedbackItems);
  const [divisions, setDivisions] = useDemoStore<ClassroomDivision[]>("b7-divisions", demoClassDivisions);
  const [auditLogs, setAuditLogs] = useDemoStore<AdminAuditLog[]>("b7-audit-logs", demoAuditLogs);

  if (view === "attendance") {
    return (
      <AttendancePanel
        role={role}
        locale={locale}
        people={school.people}
        childrenList={demoFamilyChildren}
        activeChildId={activeChildId}
        records={records}
        updateRecords={setRecords}
        auditHistory={auditHistory}
        updateAuditHistory={setAuditHistory}
        notifications={notifications}
        updateNotifications={setNotifications}
        thresholds={thresholds}
        updateAuditLogs={setAuditLogs}
      />
    );
  }

  if (view === "leave") {
    return (
      <LeaveAndIdentityPanel
        role={role}
        locale={locale}
        people={school.people}
        childrenList={demoFamilyChildren}
        activeChildId={activeChildId}
        leaves={leaves}
        updateLeaves={setLeaves}
        records={records}
        updateRecords={setRecords}
        updateAuditHistory={setAuditHistory}
        identities={identities}
        updateIdentities={setIdentities}
        updateAuditLogs={setAuditLogs}
      />
    );
  }

  if (view === "family") {
    return (
      <FamilyAndPtmPanel
        role={role}
        locale={locale}
        childrenList={demoFamilyChildren}
        activeChildId={activeChildId}
        setActiveChildId={setActiveChildId}
        attendanceRecords={records}
        thresholds={thresholds}
        contacts={contacts}
        updateContacts={setContacts}
        slots={ptmSlots}
        updateSlots={setPtmSlots}
        appointments={ptmAppointments}
        updateAppointments={setPtmAppointments}
        updateAuditLogs={setAuditLogs}
      />
    );
  }

  if (view === "feedback") {
    return (
      <FeedbackPortalPanel
        role={role}
        locale={locale}
        people={school.people}
        items={feedback}
        updateItems={setFeedback}
        updateAuditLogs={setAuditLogs}
      />
    );
  }

  return (
    <AdminOperationsPanel
      locale={locale}
      school={school}
      divisions={divisions}
      updateDivisions={setDivisions}
      attendanceRecords={records}
      thresholds={thresholds}
      updateThresholds={setThresholds}
      leaves={leaves}
      appointments={ptmAppointments}
      feedback={feedback}
      combinations={combinations}
      teaching={teaching}
      auditLogs={auditLogs}
      updateAuditLogs={setAuditLogs}
    />
  );
}
