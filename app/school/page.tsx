import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, CalendarCheck2, ChartNoAxesCombined, ClipboardList, Home, MessageSquare, ShieldCheck } from "lucide-react";
import { SchoolAcademic, type SchoolAttempt, type SchoolBookmark, type SchoolEnrollment, type SchoolMock, type SchoolTeaching } from "./academic";
import type { Combination } from "@/lib/academic";
import type { CommunityEvent } from "@/lib/community";
import { Brand } from "@/components/ui";
import { Tutor } from "@/components/learning-tools";
import { grades, subjects, type Grade, type Subject } from "@/lib/catalog";
import { languages, type Locale } from "@/lib/i18n";
import { getChapter } from "@/lib/curriculum";
import { getSchoolIdentity, type SchoolProfile } from "@/lib/school-auth";
import { liveTutorAvailable } from "@/lib/tutor";
import { signOut } from "../sign-in/actions";
import { recordLearning } from "./actions";
import { SchoolOperations, type DbAttendance, type DbAttendanceAudit, type DbAuditLog, type DbClassroomDetail, type DbEmergencyContact, type DbFeedback, type DbIdentity, type DbLeave, type DbNotification, type DbPtmAppointment, type DbPtmNote, type DbPtmSlot } from "./operations";
import { SchoolAnnouncements, SchoolAssignments, SchoolClassrooms, SchoolPlans, type Classroom, type Membership, type ParentLink, type Assignment, type Quiz, type StudyGoal, type Submission } from "./records";

const statuses: Record<string, string> = {
  saved: "Saved to your school workspace.", invalid: "Check the form values and try again.",
  forbidden: "This account cannot perform that action.", failed: "The action could not be saved. Check your access and the details you entered.",
  correct: "Correct. Your progress was saved.", practice: "Keep practicing. Your attempt was saved.",
  "sign-out-error": "Sign-out could not complete. Try again.",
};

type ProgressRecord = { user_id: string; grade: Grade; subject: Subject; topic: number; lesson_read: boolean; attempts: number; mastered: boolean };
type AssignmentWithResults = Assignment & { school_quizzes: Quiz | null; assignment_submissions: Submission[] };
type Usage = { bucket: string; requests: number };

export default async function SchoolPage({ searchParams }: {
  searchParams: Promise<{ status?: string; grade?: string; subject?: string; topic?: string; locale?: string }>;
}) {
  const identity = await getSchoolIdentity();
  if (identity.status === "unconfigured" || identity.status === "signed-out") redirect("/sign-in");
  if (identity.status !== "authenticated") return <div className="theme-surface"><main id="main" className="page-width demo-page">
    <h1>School workspace unavailable</h1>
    <p>{identity.status === "unprovisioned" ? "Your sign-in is valid. Ask your school administrator to provision your school profile." : "School data could not be loaded. Try again shortly."}</p>
    <form action={signOut}><button className="button secondary">Sign out</button></form>
  </main></div>;
  const { profile, client } = identity;
  const { status, grade: requestedGrade, subject: requestedSubject, topic: requestedTopic, locale: requestedLocale } = await searchParams;
  const grade = grades.includes(Number(requestedGrade) as Grade) ? Number(requestedGrade) as Grade : 8;
  const subject = subjects.includes(requestedSubject as Subject) ? requestedSubject as Subject : "Mathematics";
  const locale = requestedLocale && Object.hasOwn(languages, requestedLocale) ? requestedLocale as Locale : "en";
  const topic = requestedTopic === "1" ? 1 : 0;
  const admin = profile.role === "admin";
  const staff = admin || profile.role === "teacher";
  const student = profile.role === "student";
  const chapter = getChapter(grade, subject);
  const selected = chapter.topics[topic];
  const [rooms, people, memberships, links, assignments, progress, goals, announcements, usage, offerings, enrollments, teaching, attempts, bookmarks, mocks, communityDates] = await Promise.all([
    client.from("classrooms").select("id, grade, name, division").order("grade").order("name").limit(100).returns<Classroom[]>(),
    client.from("school_profiles").select("id, school_id, display_name, role").order("display_name").limit(200).returns<SchoolProfile[]>(),
    client.from("classroom_members").select("classroom_id, profile_id, role").limit(500).returns<Membership[]>(),
    admin ? client.from("parent_students").select("parent_id, student_id").limit(500).returns<ParentLink[]>() : null,
    client.from("school_assignments").select("id, classroom_id, title, instructions, subject, due_date, combination_id, secretary_rubric, school_quizzes(assignment_id, question, options), assignment_submissions(assignment_id, student_id, submitted_at, correct)").order("due_date").limit(100).returns<AssignmentWithResults[]>(),
    client.from("lesson_progress").select("user_id, grade, subject, topic, lesson_read, attempts, mastered").limit(500).returns<ProgressRecord[]>(),
    student || profile.role === "parent" ? client.from("study_goals").select("id, user_id, title, study_date, done, subject, combination_id").order("study_date").limit(100).returns<StudyGoal[]>() : null,
    client.from("school_announcements").select("id, title, body, created_at").order("created_at", { ascending: false }).limit(100),
    admin ? client.rpc("school_tutor_usage").returns<Usage[]>() : null,
    client.from("academic_combinations").select("id, label, year:academic_year, grade, stream, subjects").order("academic_year").order("grade").limit(150).returns<Combination[]>(),
    client.from("academic_enrollments").select("student_id, combination_id").limit(200).returns<SchoolEnrollment[]>(),
    staff ? client.from("academic_teaching").select("teacher_id, combination_id, subject").limit(500).returns<SchoolTeaching[]>() : null,
    client.from("academic_attempts").select("id, student_id, combination_id, lesson_id, correct").order("created_at", { ascending: false }).limit(500).returns<SchoolAttempt[]>(),
    student ? client.from("academic_bookmarks").select("combination_id, lesson_id").limit(500).returns<SchoolBookmark[]>() : null,
    student || profile.role === "parent" ? client.from("academic_mocks").select("student_id, combination_id, score, total").order("created_at", { ascending: false }).limit(200).returns<SchoolMock[]>() : null,
    profile.role === "parent" ? client.rpc("community_calendar") : null,
  ]);
  const today = new Date().toISOString().slice(0,10);
  const upcomingDates = Array.isArray(communityDates?.data) ? (communityDates.data as CommunityEvent[])
    .filter(item => item.date >= today).sort((a,b) => a.date.localeCompare(b.date)).slice(0,5) : [];

  const [schoolInfo, settingsRes, attendanceRes, auditRes, notifRes, leaveRes, identityRes, contactRes, slotRes, apptRes, noteRes, feedbackRes, detailRes, auditLogRes] = await Promise.all([
    client.from("schools").select("name").eq("id", profile.school_id).maybeSingle<{ name: string }>(),
    client.from("school_settings").select("attendance_threshold, warning_threshold").eq("school_id", profile.school_id).maybeSingle<{ attendance_threshold: number; warning_threshold: number }>(),
    client.from("attendance_records").select("id, classroom_id, student_id, attendance_date, scope_type, subject, period_number, status, note, updated_at").order("attendance_date", { ascending: false }).limit(400).returns<DbAttendance[]>(),
    client.from("attendance_audit_history").select("id, attendance_id, student_id, previous_status, new_status, reason, changed_at").order("changed_at", { ascending: false }).limit(100).returns<DbAttendanceAudit[]>(),
    student || profile.role === "parent" ? client.from("attendance_notifications").select("id, student_id, attendance_date, message, is_read").order("created_at", { ascending: false }).limit(100).returns<DbNotification[]>() : null,
    client.from("leave_requests").select("id, classroom_id, student_id, start_date, end_date, reason, status, review_note").order("created_at", { ascending: false }).limit(150).returns<DbLeave[]>(),
    client.from("student_identities").select("student_id, classroom_id, division, stream, roll_number, academic_year, opaque_token, active").limit(200).returns<DbIdentity[]>(),
    admin || profile.role === "parent" ? client.from("student_emergency_contacts").select("id, student_id, contact_name, relationship, phone, is_primary").limit(200).returns<DbEmergencyContact[]>() : null,
    client.from("ptm_availability").select("id, teacher_id, slot_date, start_time, end_time, location, is_active").order("slot_date").limit(100).returns<DbPtmSlot[]>(),
    client.from("ptm_appointments").select("id, teacher_id, parent_id, student_id, slot_date, start_time, end_time, topic, status").order("slot_date").limit(100).returns<DbPtmAppointment[]>(),
    client.from("ptm_private_notes").select("appointment_id, visibility, notes").limit(100).returns<DbPtmNote[]>(),
    student || admin ? client.from("student_feedback").select("id, student_id, category, is_anonymous, is_urgent_safeguarding, subject_area, message, status, admin_response, created_at").order("created_at", { ascending: false }).limit(100).returns<DbFeedback[]>() : null,
    client.from("classroom_details").select("classroom_id, division, academic_year, capacity, class_teacher_id").limit(100).returns<DbClassroomDetail[]>(),
    admin ? client.from("admin_audit_logs").select("id, action, target_type, details, created_at").order("created_at", { ascending: false }).limit(50).returns<DbAuditLog[]>() : null,
  ]);
  const usageRows: Usage[] = Array.isArray(usage?.data) ? usage.data : [];
  const combinations = offerings.data ?? [];
  const enrolled = student ? combinations.find(item => item.id === enrollments.data?.find(row => row.student_id === profile.id)?.combination_id) : undefined;
  const activeOfferings = combinations.flatMap(item => {
    if (admin) return [item];
    const assigned = item.subjects.filter(subject => teaching?.data?.some(row => row.teacher_id === profile.id && row.combination_id === item.id && row.subject === subject));
    return assigned.length ? [{ ...item, subjects: assigned }] : [];
  });
  const academicFailed = [offerings, enrollments, teaching, attempts, bookmarks, mocks].some(result => result?.error);
  const operationsFailed = [schoolInfo, settingsRes, attendanceRes, auditRes, notifRes, leaveRes, identityRes, contactRes, slotRes, apptRes, noteRes, feedbackRes, detailRes, auditLogRes].some(result => result?.error);
  const failed = [rooms, people, memberships, links, assignments, progress, goals, announcements, usage].some(result => result?.error);
  return <div className="theme-surface">
    <header className="site-header"><div className="page-width topbar"><Brand /><div className="header-actions"><Link href="/demo" className="button secondary">Fictional demo</Link><form action={signOut}><button className="button secondary">Sign out</button></form></div></div></header>
    <main id="main" className="page-width demo-page workspace-stack">
      <header className="workspace-heading"><p className="eyebrow uppercase">{profile.role} · School account</p><h1>Welcome, {profile.display_name}</h1><p>School records are shared only with authorized accounts.</p></header>
      <nav className="tab-row school-navigation" aria-label="School workspace">
        <a className="button secondary" href="#classes">Classrooms</a>
        <Link className="button primary" href="/school/messenger">School Messenger</Link><Link className="button secondary" href="/school/community">School community and calendar</Link>
        {!admin && <Link className="button secondary" href="/school/secretary">{staff ? "Classroom Secretary" : student ? "Homework and revision" : "Homework and progress reports"}</Link>}
        <a className="button secondary" href="#assignments">Assignments</a>
        <a className="button secondary" href="#announcements">Announcements</a>
        <a className="button secondary" href="#progress">Progress</a>
        {(student || profile.role === "parent") && <a className="button secondary" href="#plans">Study plans</a>}
        <a className="button secondary" href="#academic">Stream curriculum</a>
        {!enrolled && <a className="button secondary" href="#curriculum">Sample curriculum and tutor</a>}
        <a className="button secondary" href="#attendance">Attendance</a>
        <a className="button secondary" href="#leave">Leave requests</a>
        <a className="button secondary" href="#identity">Digital ID</a>
        {profile.role === "parent" && <a className="button secondary" href="#family">Family</a>}
        <a className="button secondary" href="#ptm">PTM</a>
        {(student || admin) && <a className="button secondary" href="#feedback">Feedback</a>}
        {admin && <a className="button secondary" href="#school-admin">School admin</a>}
        {admin && <a className="button secondary" href="#usage">Tutor usage</a>}
      </nav>
      {status && Object.hasOwn(statuses, status) && <p className="onboarding" role="status">{statuses[status]}</p>}
      {failed ? <p role="alert">Some school records could not be loaded. Verify that the school database migrations are applied and try again.</p> : <>
        <SchoolClassrooms classrooms={rooms.data ?? []} people={people.data ?? []} memberships={memberships.data ?? []} links={links?.data ?? []} admin={admin} />
        <SchoolAssignments classrooms={rooms.data ?? []} assignments={assignments.data ?? []} quizzes={(assignments.data ?? []).flatMap(item => item.school_quizzes ?? [])} submissions={(assignments.data ?? []).flatMap(item => item.assignment_submissions)} people={people.data ?? []} profile={profile} offerings={activeOfferings} />
        {profile.role === "parent" && <section className="panel workspace-card"><h2>Relevant academic deadlines</h2>
          {upcomingDates.length > 0 ? <ul className="record-list">
            {upcomingDates.map(item => <li key={item.id}><strong>{item.title}</strong><time dateTime={item.date}>{item.date}</time></li>)}
          </ul> : <p>Open the private school calendar to review approved dates.</p>}
          <Link href="/school/community" className="button secondary">Open private calendar</Link>
        </section>}
        <SchoolAnnouncements items={announcements.data ?? []} staff={staff} />
        <section className="panel workspace-card" id="progress"><h2>Curriculum progress</h2>
          {progress.data?.length ? <ul className="record-list">{progress.data.map(item => <li key={`${item.user_id}:${item.grade}:${item.subject}:${item.topic}`}>
            <div><strong>{getChapter(item.grade, item.subject).topics[item.topic].title}</strong><small>{people.data?.find(person => person.id === item.user_id)?.display_name} · Class {item.grade} · {item.subject}</small></div>
            <span>{item.lesson_read ? "Read" : "Unread"} · {item.attempts} attempts · {item.mastered ? "Mastered" : "In progress"}</span>
          </li>)}</ul> : <p>No visible progress has been recorded.</p>}
        </section>
        {(student || profile.role === "parent") && <SchoolPlans goals={enrolled ? (goals?.data ?? []).filter(item => item.combination_id === enrolled.id || !item.combination_id) : goals?.data ?? []} profile={profile} people={people.data ?? []} combination={enrolled} />}
        {admin && <section className="panel workspace-card" id="usage"><h2>Connected tutor usage</h2><p>Reserved requests by UTC hour over the last seven days. No conversation text is stored in these counters.</p>
          {usageRows.length ? <ul className="record-list">{usageRows.map(row => <li key={row.bucket}><time dateTime={row.bucket}>{new Date(row.bucket).toISOString().slice(0, 16).replace("T", " ")} UTC</time><span>{row.requests} requests</span></li>)}</ul> : <p>No connected tutor requests recorded.</p>}
        </section>}
      </>}
      {academicFailed ? <p id="academic" role="alert">Stream curriculum is unavailable. Apply the current database migrations.</p> :
        <SchoolAcademic profile={profile} people={people.data ?? []} combinations={combinations} enrollments={enrollments.data ?? []}
          teaching={teaching?.data ?? []} attempts={[...(attempts.data ?? [])].reverse()} bookmarks={bookmarks?.data ?? []}
          mocks={[...(mocks?.data ?? [])].reverse()} locale={locale} liveAvailable={liveTutorAvailable()} />}
      {operationsFailed ? <p id="attendance" role="alert">Attendance and administration workspace is unavailable. Apply the Batch 7 database migration.</p> :
        <SchoolOperations
          profile={profile}
          schoolName={schoolInfo.data?.name ?? "School workspace"}
          people={people.data ?? []}
          classrooms={rooms.data ?? []}
          memberships={memberships.data ?? []}
          links={links?.data ?? []}
          thresholds={{
            minimumPercent: settingsRes.data?.attendance_threshold ?? 75,
            warningPercent: settingsRes.data?.warning_threshold ?? 80,
          }}
          attendance={attendanceRes.data ?? []}
          auditHistory={auditRes.data ?? []}
          notifications={notifRes?.data ?? []}
          leaves={leaveRes.data ?? []}
          identities={identityRes.data ?? []}
          contacts={contactRes?.data ?? []}
          ptmSlots={slotRes.data ?? []}
          ptmAppointments={apptRes.data ?? []}
          ptmNotes={noteRes.data ?? []}
          feedback={feedbackRes?.data ?? []}
          classroomDetails={detailRes.data ?? []}
          auditLogs={auditLogRes?.data ?? []}
        />}
      {!enrolled && <section className="panel workspace-card" id="curriculum"><h2>Sample curriculum</h2><p>Original sample lessons with incomplete syllabus coverage.</p>
        <form className="editor-form" action="/school">
          <label>Curriculum class<select name="grade" defaultValue={grade}>{grades.map(level => <option key={level}>{level}</option>)}</select></label>
          <label>Curriculum subject<select name="subject" defaultValue={subject}>{subjects.map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Topic<select name="topic" defaultValue={topic}><option value={0}>Learn the concept</option><option value={1}>Apply the concept</option></select></label>
          <label>Tutor language<select name="locale" defaultValue={locale}>{Object.entries(languages).map(([code, language]) => <option key={code} value={code} lang={code}>{language}</option>)}</select></label>
          <div className="wide"><button className="button secondary">Open sample chapter</button></div>
        </form>
        <h3>{chapter.title} · {topic === 0 ? "Concept" : "Practice"}</h3><p>{selected.lesson.concept}</p><p className="example">{selected.lesson.example}</p>
        <details className="revision"><summary>Revision notes</summary><p>{selected.revision[0]}</p></details>
        {student && <>
          <form action={recordLearning}><LearningFields grade={grade} subject={subject} topic={topic} locale={locale} /><button className="button secondary">Mark lesson as read</button></form>
          <form action={recordLearning} className="chapter-path">
            <LearningFields grade={grade} subject={subject} topic={topic} locale={locale} />
            <fieldset><legend>{selected.lesson.question}</legend>{selected.lesson.options.map((option, index) => <label className="quiz-option" key={option}><input type="radio" name="option" value={index} required />{option}</label>)}</fieldset>
            <button className="button primary">Check answer</button>
          </form>
        </>}
        <Tutor key={`${grade}:${subject}:${topic}`} grade={grade} subject={subject} topic={topic} locale={locale} liveAvailable={liveTutorAvailable()} schoolSession />
      </section>}
    </main>
    <nav className="school-mobile-nav" aria-label="Primary school navigation">
      <a href="#classes"><Home size={18} aria-hidden="true" /><span>Overview</span></a>
      {admin ? <>
        <a href="#attendance"><CalendarCheck2 size={18} aria-hidden="true" /><span>Attendance</span></a>
        <a href="#school-admin"><Building2 size={18} aria-hidden="true" /><span>School admin</span></a>
        <a href="#usage"><ShieldCheck size={18} aria-hidden="true" /><span>Audit</span></a>
      </> : <>
        <a href="#assignments"><ClipboardList size={18} aria-hidden="true" /><span>Assignments</span></a>
        <a href="#attendance"><CalendarCheck2 size={18} aria-hidden="true" /><span>Attendance</span></a>
        <a href="#progress"><ChartNoAxesCombined size={18} aria-hidden="true" /><span>Progress</span></a>
      </>}
      <Link href="/school/messenger"><MessageSquare size={18} aria-hidden="true" /><span>Messages</span></Link>
    </nav>
  </div>;
}

function LearningFields({ grade, subject, topic, locale }: { grade: Grade; subject: Subject; topic: number; locale: Locale }) {
  return <><input type="hidden" name="grade" value={grade} /><input type="hidden" name="subject" value={subject} /><input type="hidden" name="topic" value={topic} /><input type="hidden" name="locale" value={locale} /></>;
}
