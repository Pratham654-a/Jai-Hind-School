"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Bell, BookOpen, Building2, CalendarCheck2, CalendarDays, ChartNoAxesCombined, ClipboardList, GraduationCap, HeartHandshake, LayoutDashboard, LogOut, MessageSquareWarning, Settings, Sparkles, Users } from "lucide-react";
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

export function Dashboard({ role, initialGrade, initialSubject, initialView, liveTutor }: {
  role: Role; initialGrade: Grade; initialSubject?: Subject; initialView?: string; liveTutor: boolean;
}) {
  const [locale, setLocale] = useDemoStore<Locale>("locale", "en");
  const [theme, setTheme] = useTheme();
  const [progress, setProgress] = useDemoStore<Progress>("progress", {});
  const [tasks, setTasks] = useDemoStore<StudyTask[]>("planner", []);
  const [activity, setActivity] = useDemoStore<Activity[]>("activity", []);
  const [school, setSchool] = useDemoStore<School>("school", demoSchool);
  const [submissions, setSubmissions] = useDemoStore<Record<string, Submission>>("submissions", {});
  const [view, setView] = useState<View>(roleViews[role].includes(initialView as View) ? initialView as View : "overview");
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
    document.getElementById("main")?.focus();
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

  return <div className="dashboard theme-surface" data-theme={theme}>
    <header className="site-header"><div className="page-width topbar">
      <Brand /><div className="header-actions" lang={locale}><LanguagePicker locale={locale} onChange={setLocale} />
      <ThemeSwitch theme={theme} onChange={setTheme} locale={locale} />
      <Link className="button secondary header-exit" href="/demo"><LogOut size={16} />{copy.logout}</Link></div>
    </div></header>
    <div className="page-width dashboard-layout">
      <aside className="side-panel">
        <div className="profile"><span aria-hidden="true">{profile.name.split(" ").map(word => word[0]).join("")}</span><div><strong>{profile.name}</strong><small>{profile.detail}</small></div></div>
        <nav aria-label="Dashboard navigation" lang={locale}>{views.filter(item => roleViews[role].includes(item.id)).map(({ id, icon: Icon }) =>
          <button type="button" key={id} aria-current={view === id ? "page" : undefined} onClick={() => selectView(id)}><Icon size={18} aria-hidden="true" />{copy[id]}</button>)}</nav>
        <Link className="text-link switch-profile" href="/demo" lang={locale}><Users size={17} /> {copy.switch}</Link>
      </aside>
      <main id="main" tabIndex={-1} className="dashboard-main">
        <header className="workspace-heading">
          <p className="eyebrow uppercase">{role === "admin" ? "Administrator" : role} dashboard · Demo</p>
          <h1 lang={view === "overview" ? "en" : locale}>{view === "overview" ? `Welcome, ${profile.name.split(" ")[0]}!` : copy[view]}</h1>
          {view === "overview" && <p>Fictional demo profiles. Activity stays in this browser and is shared between demo roles.</p>}
        </header>
        {view === "overview" && <Onboarding role={role} locale={locale} />}
        {view === "overview" && role === "student" && <Card title={enrolled ? `Class ${enrolled.grade} · ${enrolled.stream} · ${enrolled.label}` : "Choose your curriculum"}>
          <p>{enrolled ? enrolled.subjects.join(" · ") : "Choose your class and an approved combination to personalize lessons, assignments and study planning."}</p>
          <button className="button secondary" onClick={() => selectView("curriculum")}>{enrolled ? "Open enrolled curriculum" : "Set up enrollment"}</button>
        </Card>}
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
          {role === "teacher" && <Card title="Class 8 demo roster" icon={<Users size={20} />}><ul className="record-list">{school.people.filter(person => person.grade === 8 && person.role === "student").map(person => <li key={person.id}><strong>{person.name}</strong><span>{person.id === "aarav" ? "Interactive demo profile" : "Sample profile"}</span></li>)}</ul><div className="tab-row"><button className="button primary" onClick={() => selectView("subjects")}>Preview lessons <ArrowRight size={17} /></button><button className="button secondary" onClick={() => selectView("classroom")}>Manage classroom</button></div></Card>}
          {role === "parent" && <>
            <Card title="Aarav’s study goals"><p>{relevantTasks.filter(task => task.done).length} of {relevantTasks.length} completed.</p><button className="button primary" onClick={() => selectView("planner")}>View study planner <ArrowRight size={17} /></button></Card>
            <Assignments {...assignmentProps} />
          </>}
          {role === "admin" && <Card title="School administration"><p>Manage the fictional school directory and publish updates to the demo community.</p><div className="tab-row"><button className="button primary" onClick={() => selectView("directory")}>Manage directory</button><button className="button secondary" onClick={() => selectView("school")}>Open school life</button></div></Card>}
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
          <Link className="button secondary" href="/demo/secretary">Classroom Secretary demo</Link><SchoolLife school={school} role={role} grade={enrolled?.grade ?? (role === "parent" ? 8 : grade)} update={setSchool} /></>}
      </main>
    </div>
  </div>;
}
