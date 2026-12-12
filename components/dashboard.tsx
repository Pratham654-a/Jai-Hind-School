"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Bell, BookOpen, Building2, CalendarCheck2, CalendarDays, ChartNoAxesCombined, ClipboardList, GraduationCap, HeartHandshake, LayoutDashboard, LogOut, MessageSquare, MessageSquareWarning, MoreHorizontal, Settings, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { grades, subjects, lessonKey, type Grade, type Role, type Subject } from "@/lib/catalog";
import { defaultCombinations, type AcademicAttempt, type Combination, type Enrollment } from "@/lib/academic";
import { AcademicProgress, AcademicWorkspace, academicCopy, demoTeaching, type Teaching } from "./academic-workspace";
import { getChapter } from "@/lib/curriculum";
import { profiles, summarize, type Progress, type StudyTask } from "@/lib/demo";
import { messages, workspaceMessages, type Locale } from "@/lib/i18n";
import { batch7NavLabels } from "@/lib/i18n-batch7";
import { Batch7Workspace, type Batch7View } from "./batch7/Batch7Workspace";
import { dateKey, demoSchool, newId, type Activity, type School, type Submission, type PracticeRecommendation } from "@/lib/school";
import { demoAttendanceRecords, summarizeAttendance, type AttendanceRecord } from "@/lib/batch7";
import { Brand, LanguagePicker, subjectDescriptions, subjectIcons } from "./ui";
import { useDemoStore } from "./use-demo-store";
import { LessonPanel, Planner, Tutor } from "./learning-tools";
import { Assignments, Card, Directory, SchoolLife } from "./school-workspace";
import { DailyLearning, Onboarding, Reports } from "./insights";
import { ThemeSwitch, useTheme } from "./preferences";

const views = [
  { id: "overview", icon: LayoutDashboard }, { id: "curriculum", icon: GraduationCap }, { id: "subjects", icon: BookOpen },
  { id: "assignments", icon: ClipboardList }, { id: "progress", icon: ChartNoAxesCombined },
  { id: "planner", icon: CalendarDays }, { id: "tutor", icon: Sparkles },
  { id: "classroom", icon: Users }, { id: "directory", icon: Settings },
  { id: "attendance", icon: CalendarCheck2 }, { id: "leave", icon: BadgeCheck },
  { id: "family", icon: HeartHandshake }, { id: "feedback", icon: MessageSquareWarning },
  { id: "adminOps", icon: Building2 }, { id: "school", icon: Bell },
] as const;
type View = typeof views[number]["id"];

const roleViews: Record<Role, readonly View[]> = {
  student: ["overview", "curriculum", "subjects", "assignments", "progress", "planner", "tutor", "attendance", "leave", "feedback", "school"],
  teacher: ["overview", "curriculum", "subjects", "assignments", "progress", "classroom", "attendance", "leave", "family", "school"],
  parent: ["overview", "curriculum", "assignments", "progress", "planner", "attendance", "leave", "family", "school"],
  admin: ["overview", "curriculum", "directory", "attendance", "leave", "family", "feedback", "adminOps", "school"],
};

const mobileViews: Record<Role, readonly View[]> = {
  student: ["overview", "subjects", "assignments", "planner", "tutor", "progress"],
  teacher: ["overview", "assignments", "classroom", "attendance", "school"],
  parent: ["overview", "assignments", "progress", "family", "attendance"],
  admin: ["overview", "directory", "attendance", "adminOps", "school"],
};

type DashboardAction = { label: string; icon: LucideIcon; view: View };

function DashboardShortcuts({ role, labels, onSelect }: {
  role: Role; labels: Record<string, string>; onSelect: (view: View) => void;
}) {
  const action = (view: View, icon: LucideIcon): DashboardAction => ({
    label: view === "progress" ? "Open learning report" : `Open ${labels[view]}`,
    icon,
    view,
  });
  const actions: Record<Role, DashboardAction[]> = {
    student: [action("subjects", BookOpen), action("planner", CalendarDays), action("tutor", Sparkles), action("attendance", CalendarCheck2)],
    teacher: [action("assignments", ClipboardList), action("classroom", Users), action("attendance", CalendarCheck2), action("progress", ChartNoAxesCombined)],
    parent: [action("assignments", ClipboardList), action("progress", ChartNoAxesCombined), action("family", HeartHandshake), action("attendance", CalendarCheck2)],
    admin: [action("directory", Users), action("attendance", CalendarCheck2), action("adminOps", Building2), action("school", Bell)],
  };
  return <section className="dashboard-shortcuts" aria-labelledby="shortcuts-title">
    <div className="section-heading"><div><p className="eyebrow">YOUR WORKSPACE</p><h2 id="shortcuts-title">Quick access</h2></div></div>
    <div className="shortcut-grid">{actions[role].map(({ label, icon: Icon, view }) =>
      <button className="panel shortcut-card" type="button" key={view} onClick={() => onSelect(view)}>
        <span className="shortcut-icon"><Icon size={20} aria-hidden="true" /></span><span>{label}</span><ArrowRight size={16} aria-hidden="true" />
      </button>)}
    </div>
  </section>;
}

export function Dashboard({ role, initialGrade, initialSubject, initialView, liveTutor }: {
  role: Role; initialGrade: Grade; initialSubject?: Subject; initialView?: string; liveTutor: boolean;
}) {
  const [locale, setLocale] = useDemoStore<Locale>("locale", "en");
  const [theme, setTheme] = useTheme();
  const [progress, setProgress] = useDemoStore<Progress>("progress", {});
  const [tasks, setTasks] = useDemoStore<StudyTask[]>("planner", []);
  const [activity, setActivity] = useDemoStore<Activity[]>("activity", []);
  const [attendance] = useDemoStore<AttendanceRecord[]>("b7-attendance", demoAttendanceRecords);
  const [school, setSchool] = useDemoStore<School>("school", demoSchool);
  const [submissions, setSubmissions] = useDemoStore<Record<string, Submission>>("submissions", {});
  const [seenNotifications] = useDemoStore<string[]>(`notifications:${role}`, []);
  const [view, setView] = useState<View>(roleViews[role].includes(initialView as View) ? initialView as View : "overview");
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [schoolSection, setSchoolSection] = useState<"announcements" | "calendar" | "timetable" | "notifications">("announcements");
  const [grade, setGrade] = useState(initialGrade);
  const [subject, setSubject] = useState<Subject>(initialSubject ?? "Mathematics");
  const [topic, setTopic] = useState(0);
  const [combinations, setCombinations] = useDemoStore<Combination[]>("academic-offerings", defaultCombinations);
  const [enrollment, setEnrollment] = useDemoStore<Enrollment | null>("academic-enrollment", null);
  const [teaching, setTeaching] = useDemoStore<Teaching[]>("academic-teaching", demoTeaching);
  const [academicAttempts] = useDemoStore<AcademicAttempt[]>("academic-attempts", []);
  const enrolled = (role === "student" || role === "parent") ? combinations.find(item => item.id === enrollment?.combinationId) : undefined;
  const relevantTasks = enrolled ? tasks.filter(task => task.combinationId === enrolled.id || (!task.combinationId && enrolled.grade === 8)) : tasks.filter(task => !task.combinationId);
  const copy = { ...messages[locale], ...workspaceMessages[locale], ...batch7NavLabels[locale], curriculum: academicCopy[locale].curriculum };
  const profile = profiles[role];
  const summary = summarize(progress);
  const key = lessonKey(grade, subject);
  const topicKey = topic === 0 ? key : `${key}:${topic}`;
  const chapter = getChapter(grade, subject);
  const attendanceRecords = attendance.filter(item => item.scopeType === "daily" &&
    (role === "admin" || item.classroomId === "8-A" && (role === "teacher" || item.studentId === "aarav")));
  const attendanceSummary = summarizeAttendance(attendanceRecords);
  const notificationItems = [
    ...school.announcements,
    ...school.events,
    ...school.assignments.filter(item => role === "teacher" || role === "admin" || item.grade === (enrolled?.grade ?? grade))
      .map(item => ({ id: item.id, title: item.title, body: `Assignment · Class ${item.grade} · ${item.subject}`, date: item.due })),
  ];
  const unreadNotifications = notificationItems.filter(item => !seenNotifications.includes(item.id)).length;

  function record(kind: Activity["kind"], correct?: boolean) {
    if (role !== "student") return;
    const event = { id: newId(), date: dateKey(), grade, subject, topic, kind, correct };
    setActivity(current => [...current, event]);
    setProgress(current => {
      const entry = current[topicKey] ?? { read: false, attempts: 0, correct: false };
      return { ...current, [topicKey]: kind === "read" ? { ...entry, read: true } :
        { ...entry, attempts: entry.attempts + 1, correct: entry.correct || Boolean(correct) } };
    });
  }

  function selectView(next: View) {
    setView(next);
    setMobileMoreOpen(false);
    document.getElementById("main")?.focus();
  }

  function openNotifications() {
    setSchoolSection("notifications");
    selectView("school");
  }

  function openPractice(item: PracticeRecommendation) {
    setGrade(item.grade);
    setSubject(item.subject);
    setTopic(item.topic);
    selectView("subjects");
  }

  const stats = role === "admin" ? [
    { label: "Active classes", value: school.classes.length, icon: GraduationCap },
    { label: "Active subjects", value: school.subjects.length, icon: BookOpen },
    { label: "Fictional profiles", value: school.people.length, icon: Users },
  ] : [
    { label: "Lessons read", value: summary.read, icon: BookOpen },
    { label: "Quizzes mastered", value: summary.mastered, icon: ChartNoAxesCombined },
    { label: "Quiz attempts", value: summary.attempts, icon: GraduationCap },
  ];
  const assignmentProps = { role, school, grade, submissions, updateSchool: setSchool, updateSubmissions: setSubmissions, combination: enrolled, combinations, teaching };
  const visibleMobileViews = mobileViews[role];
  const moreViews = roleViews[role].filter(item => !visibleMobileViews.includes(item));

  return <div className="dashboard theme-surface" data-theme={theme}>
    <header className="site-header"><div className="page-width topbar">
      <Brand /><div className="header-actions" lang={locale}><LanguagePicker locale={locale} onChange={setLocale} />
      <ThemeSwitch theme={theme} onChange={setTheme} locale={locale} />
      <button className="button secondary notification-button" type="button" onClick={openNotifications}>
        <Bell size={17} aria-hidden="true" /><span className="notification-label">Notifications</span>
        {unreadNotifications > 0 && <span className="notification-count">{unreadNotifications}</span>}
      </button>
      <Link className="button secondary dashboard-messages" href="/demo/community"><MessageSquare size={17} aria-hidden="true" /><span>School messages</span></Link>
      <Link className="button secondary mobile-profile-switch" href="/demo"><Users size={16} aria-hidden="true" />{copy.switch}</Link>
      <Link className="button secondary header-exit" href="/demo"><LogOut size={16} />{copy.logout}</Link></div>
    </div></header>
    <div className="page-width dashboard-layout">
      <aside className="side-panel">
        <div className="profile"><span aria-hidden="true">{profile.name.split(" ").map(word => word[0]).join("")}</span><div><strong>{profile.name}</strong><small>{profile.detail}</small></div></div>
        <nav aria-label="Dashboard navigation" lang={locale}>{views.filter(item => roleViews[role].includes(item.id)).map(({ id, icon: Icon }) =>
          <button type="button" key={id} aria-current={view === id ? "page" : undefined} onClick={() => selectView(id)}><Icon size={18} aria-hidden="true" />{copy[id]}</button>)}</nav>
        <Link className="text-link side-message-link" href="/demo/community"><MessageSquare size={17} aria-hidden="true" />School messages</Link>
        <Link className="text-link switch-profile" href="/demo" lang={locale}><Users size={17} /> {copy.switch}</Link>
        <Link className="text-link side-about-link" href="/about"><Settings size={17} aria-hidden="true" />About the developer</Link>
      </aside>
      <main id="main" tabIndex={-1} className="dashboard-main">
        <header className="workspace-heading">
          <p className="eyebrow uppercase"><span>{role === "admin" ? "Administrator" : role} dashboard</span><span className="demo-pill">Fictional demo</span></p>
          <h1 lang={view === "overview" ? "en" : locale}>{view === "overview" ? `Welcome, ${profile.name.split(" ")[0]}!` : copy[view]}</h1>
          {view === "overview" && <p>Fictional demo profiles. Activity stays in this browser and is shared between demo roles.</p>}
        </header>
        {view === "overview" && <Onboarding role={role} locale={locale} />}
        {view === "overview" && <DashboardShortcuts role={role} labels={copy} onSelect={selectView} />}
        {view === "overview" && role === "student" && <Card title={enrolled ? `Class ${enrolled.grade} · ${enrolled.stream} · ${enrolled.label}` : "Choose your curriculum"}>
          <p>{enrolled ? enrolled.subjects.join(" · ") : "Choose your class and an approved combination to personalize lessons, assignments and study planning."}</p>
          <button className="button secondary" onClick={() => selectView("curriculum")}>{enrolled ? "Open enrolled curriculum" : "Set up enrollment"}</button>
        </Card>}
        {view === "overview" && (role === "student" || role === "parent" || role === "teacher" || role === "admin") &&
          <section className="panel workspace-card attendance-summary-card" aria-labelledby="attendance-summary-title">
            <div className="list-heading"><div><p className="eyebrow">ATTENDANCE</p><h2 id="attendance-summary-title">{role === "teacher" ? "Class 8 attendance" : role === "admin" ? "School attendance" : "Attendance summary"}</h2></div>
              <button className="button secondary" type="button" onClick={() => selectView("attendance")}>View records</button></div>
            {attendanceSummary.total > 0 && attendanceSummary.percentage !== null ?
              <><p><strong>{attendanceSummary.percentage}%</strong> across {attendanceSummary.total} recorded school days · fictional demo records</p>
                <progress aria-label="Recorded attendance percentage" max={100} value={attendanceSummary.percentage}>{attendanceSummary.percentage}%</progress></> :
              <p>No attendance records are available for this view yet.</p>}
          </section>}
        {view === "overview" && role === "student" && <section className="panel workspace-card">
          <div className="list-heading"><div><p className="eyebrow">KEEP EXPLORING</p><h2>Subjects</h2></div><button className="button secondary" onClick={() => selectView("subjects")}>All subjects</button></div>
          <div className="subject-grid dashboard-subject-overview">{subjects.map((name, index) => {
            const Icon = subjectIcons[name];
            return <button key={name} className="panel subject-choice" onClick={() => { setSubject(name); setTopic(0); selectView("subjects"); }}>
              <span className={`subject-icon tone-${index}`}><Icon size={20} aria-hidden="true" /></span><strong>{name}</strong><small>{subjectDescriptions[name]}</small>
            </button>;
          })}</div>
        </section>}
        {view === "overview" && (role === "student" || role === "parent") && <section className="planned-grid" aria-label="Planned features">
          {role === "student" ? <>
            <article className="planned-card"><span className="planned-label">Planned</span><strong>Expanded examination planning</strong><p>More exam preparation tools are not available in this demo yet.</p></article>
            <article className="planned-card"><span className="planned-label">Planned</span><strong>Expanded rewards experience</strong><p>Existing practice and progress remain available; additional rewards are planned.</p></article>
          </> : <>
            <article className="planned-card"><span className="planned-label">Planned</span><strong>Formal report cards</strong><p>Current progress and approved teacher feedback are available in their existing sections.</p></article>
            <article className="planned-card"><span className="planned-label">Planned</span><strong>Fee management</strong><p>Fee records and payments are not available in this demo.</p></article>
          </>}
        </section>}
        {(view === "overview" || view === "progress") && enrolled && <Card title="Enrolled subject performance"><AcademicProgress combination={enrolled} attempts={academicAttempts} /></Card>}
        {(view === "curriculum" || (role === "student" && enrolled && (view === "subjects" || view === "tutor"))) &&
          <AcademicWorkspace key={view} role={role} locale={locale} combinations={combinations} enrollment={enrollment} updateEnrollment={setEnrollment}
            teaching={teaching} updateCombinations={setCombinations} updateTeaching={setTeaching} initialMode={view === "tutor" ? "tutor" : "lesson"} />}
        {(view === "overview" || view === "progress") &&
          <div className="stat-grid">{stats.map(({ label, value, icon: Icon }, index) => <article className="panel stat" key={label}><span className={`subject-icon tone-${index}`}><Icon size={21} aria-hidden="true" /></span><strong>{value}</strong><span>{label}</span></article>)}</div>}
        {view === "overview" && <div className="workspace-stack">
          {role === "student" && <>
            {!enrolled && <section className="resume"><div><p className="eyebrow">CLASS {grade} · {subject.toUpperCase()}</p><h2>{chapter.title}</h2><p>Review the concept, then try a worked example and quiz.</p></div><button className="button primary" onClick={() => selectView("subjects")}>Open lesson <ArrowRight size={17} /></button><Image className="resume-art" src="/school-study.webp" alt="" width={180} height={112} /></section>}
            <DailyLearning activity={activity} locale={locale} /><Assignments {...assignmentProps} compact />
          </>}
          {role === "teacher" && <Card title="Class 8 demo roster" icon={<Users size={20} />}><ul className="record-list">{school.people.filter(person => person.grade === 8 && person.role === "student").map(person => <li key={person.id}><strong>{person.name}</strong><span>{person.id === "aarav" ? "Interactive demo profile" : "Sample profile"}</span></li>)}</ul><div className="tab-row"><button className="button primary" onClick={() => selectView("subjects")}>Preview lessons <ArrowRight size={17} /></button><button className="button secondary" onClick={() => selectView("classroom")}>Manage classroom</button></div>
            <p className="submission-summary">{Object.keys(submissions).length ? `${Object.keys(submissions).length} submission${Object.keys(submissions).length === 1 ? "" : "s"} recorded in this fictional demo.` : "No student submissions have been recorded yet."}</p>
            <Link href="/demo/secretary" className="button secondary">Open Classroom Secretary</Link></Card>}
          {role === "parent" && <>
            <Card title="Aarav’s study goals"><p>{relevantTasks.filter(task => task.done).length} of {relevantTasks.length} completed.</p><button className="button primary" onClick={() => selectView("planner")}>View study planner <ArrowRight size={17} /></button>
              <Link href="/demo/community" className="button secondary">School messages & resources</Link>
            </Card>
            <Assignments {...assignmentProps} />
          </>}
          {role === "admin" && <Card title="School administration"><p>Manage the fictional school directory and publish updates to the demo community.</p><div className="tab-row"><button className="button primary" onClick={() => selectView("directory")}>Manage directory</button><button className="button secondary" onClick={() => selectView("school")}>Open school life</button><button className="button secondary" onClick={() => selectView("adminOps")}>Open audit and safeguarding</button></div><Link href="/demo/community" className="button secondary">Manage school community</Link></Card>}
          {(role === "student" || role === "parent") && <Reports activity={activity} progress={progress} role={role} locale={locale} openPractice={openPractice} />}
        </div>}
        {view === "progress" && <div className="workspace-stack">
          <Reports activity={activity} progress={progress} role={role} locale={locale} openPractice={openPractice} learners={school.people.filter(person => person.role === "student")} />
          <Card title={role === "student" ? "Your chapter activity" : "Aarav’s chapter activity"}>
            {Object.keys(progress).length === 0 ? <p>No chapter activity yet.</p> : <ul className="record-list">{grades.flatMap(level => subjects.flatMap(name => getChapter(level, name).topics.map(({ title }, index) => {
              const id = lessonKey(level, name) + (index ? `:${index}` : "");
              const entry = progress[id];
              return entry && <li key={id}><div><strong>{title}</strong><small>Class {level} · {name}</small></div><span>{entry.read ? "Read" : "Unread"} · {entry.attempts} {entry.attempts === 1 ? "attempt" : "attempts"}{entry.correct ? " · Mastered" : ""}</span></li>;
            })))}</ul>}
          </Card>
        </div>}
        {!enrolled && (view === "subjects" || view === "tutor") && <div className="filters">
          <label><span lang={locale}>{copy.class}</span><select value={grade} onChange={event => { setGrade(Number(event.target.value) as Grade); setTopic(0); }}>{grades.map(level => <option key={level} value={level}>{copy.class} {level}</option>)}</select></label>
          <label><span lang={locale}>{copy.subjects}</span><select value={subject} onChange={event => { setSubject(event.target.value as Subject); setTopic(0); }}>{subjects.map(name => <option key={name}>{name}</option>)}</select></label>
          {view === "tutor" && <label>Chapter topic<select value={topic} onChange={event => setTopic(Number(event.target.value))}>{chapter.topics.map((entry, index) => <option key={entry.id} value={index}>{entry.title}</option>)}</select></label>}
        </div>}
        {!enrolled && view === "subjects" && <>
          <div className="subject-grid dashboard-subjects" aria-label="Select a subject">{subjects.map((name, index) => {
            const Icon = subjectIcons[name];
            return <button key={name} className="panel subject-choice" aria-pressed={name === subject} onClick={() => { setSubject(name); setTopic(0); }}><span className={`subject-icon tone-${index}`}><Icon size={21} aria-hidden="true" /></span><strong>{name}</strong><small aria-hidden="true">{subjectDescriptions[name]}</small></button>;
          })}</div>
          <div className="chapter-path"><p>Original sample curriculum · Incomplete syllabus coverage</p><div className="tab-row" aria-label="Chapter topics">{chapter.topics.map((entry, index) =>
            <button className="button secondary" key={entry.id} aria-pressed={index === topic} onClick={() => setTopic(index)}>{index === 0 ? "Learn the concept" : entry.title}</button>)}</div></div>
          <LessonPanel key={topicKey} grade={grade} subject={subject} topic={topic} read={progress[topicKey]?.read ?? false} preview={role === "teacher"}
            onRead={() => record("read")} onAttempt={correct => record("quiz", correct)} />
        </>}
        {view === "planner" && <Planner tasks={relevantTasks} update={setTasks} readOnly={role === "parent"} combination={enrolled} />}
        {!enrolled && view === "tutor" && <Tutor key={topicKey} grade={grade} subject={subject} topic={topic} locale={locale} liveAvailable={liveTutor} />}
        {view === "assignments" && <>
          {role === "student" && !enrolled && <div className="filters"><label>Assignment class<select value={grade} onChange={event => { setGrade(Number(event.target.value) as Grade); setTopic(0); }}>{grades.map(level => <option key={level} value={level}>Class {level}</option>)}</select></label></div>}
          <Assignments {...assignmentProps} />
        </>}
        {view === "classroom" && <Directory school={school} update={setSchool} teacher />}
        {view === "directory" && <Directory school={school} update={setSchool} />}
        {(view === "attendance" || view === "leave" || view === "family" || view === "feedback" || view === "adminOps") &&
          <Batch7Workspace view={view as Batch7View} role={role} locale={locale} school={school} combinations={combinations} teaching={teaching} />}
        {view === "school" && <><Link className="button secondary" href="/demo/community">School community and calendar demo</Link>
          <Link className="button secondary" href="/demo/secretary">Classroom Secretary demo</Link><SchoolLife school={school} role={role} grade={enrolled?.grade ?? (role === "parent" ? 8 : grade)}
            update={setSchool} initialSection={schoolSection} section={schoolSection} onSectionChange={setSchoolSection} /></>}
      </main>
      <nav className="mobile-bottom-nav" aria-label="Primary navigation" lang={locale}>
        {visibleMobileViews.map(id => {
          const Icon = views.find(item => item.id === id)!.icon;
          return <button type="button" key={id} aria-current={view === id ? "page" : undefined} onClick={() => selectView(id)}>
            <Icon size={19} aria-hidden="true" /><span>{copy[id]}</span>
          </button>;
        })}
        <button type="button" aria-expanded={mobileMoreOpen} aria-controls="mobile-nav-menu" onClick={() => setMobileMoreOpen(open => !open)}>
          <MoreHorizontal size={19} aria-hidden="true" /><span>More</span>
        </button>
      </nav>
      {mobileMoreOpen && <nav className="mobile-nav-menu" id="mobile-nav-menu" aria-label="More navigation" lang={locale}>
        {moreViews.map(id => {
          const Icon = views.find(item => item.id === id)!.icon;
          return <button type="button" key={id} aria-current={view === id ? "page" : undefined} onClick={() => selectView(id)}>
            <Icon size={18} aria-hidden="true" />{copy[id]}
          </button>;
        })}
        <Link href="/demo/community"><MessageSquare size={18} aria-hidden="true" />School messages & resources</Link>
        <Link href="/about"><Settings size={18} aria-hidden="true" />About the developer</Link>
        <Link href="/demo"><Users size={18} aria-hidden="true" />{copy.switch}</Link>
      </nav>}
    </div>
  </div>;
}
