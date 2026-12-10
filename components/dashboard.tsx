"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, CalendarDays, ChartNoAxesCombined, GraduationCap, LayoutDashboard, LogOut, Sparkles, Users } from "lucide-react";
import { useState } from "react";
import { grades, subjects, getLesson, lessonKey, type Grade, type Role, type Subject } from "@/lib/catalog";
import { profiles, summarize, type Progress, type StudyTask } from "@/lib/demo";
import { messages, type Locale } from "@/lib/i18n";
import { Brand, LanguagePicker, subjectIcons } from "./ui";
import { useDemoStore } from "./use-demo-store";
import { LessonPanel, Planner, Tutor } from "./learning-tools";

const views = [
  { id: "overview", icon: LayoutDashboard },
  { id: "subjects", icon: BookOpen },
  { id: "progress", icon: ChartNoAxesCombined },
  { id: "planner", icon: CalendarDays },
  { id: "tutor", icon: Sparkles },
] as const;
type View = typeof views[number]["id"];

const roleViews: Record<Role, readonly View[]> = {
  student: ["overview", "subjects", "progress", "planner", "tutor"],
  teacher: ["overview", "subjects", "progress"],
  parent: ["overview", "progress", "planner"],
};
const roster = [
  { name: "Aarav Patil", detail: "Interactive demo profile" },
  { name: "Sana Shaikh", detail: "Sample profile" },
  { name: "Vihaan Jadhav", detail: "Sample profile" },
];

export function Dashboard({ role, initialGrade, initialSubject, initialView }: {
  role: Role; initialGrade: Grade; initialSubject?: Subject; initialView?: string;
}) {
  const [locale, setLocale] = useDemoStore<Locale>("locale", "en");
  const [progress, setProgress] = useDemoStore<Progress>("progress", {});
  const [tasks, setTasks] = useDemoStore<StudyTask[]>("planner", []);
  const [view, setView] = useState<View>(roleViews[role].includes(initialView as View) ? initialView as View : "overview");
  const [grade, setGrade] = useState(initialGrade);
  const [subject, setSubject] = useState<Subject>(initialSubject ?? "Mathematics");
  const profile = profiles[role];
  const copy = messages[locale];
  const summary = summarize(progress);
  const key = lessonKey(grade, subject);
  const lesson = getLesson(grade, subject);

  function record(change: (entry: Progress[string]) => Progress[string]) {
    if (role !== "student") return;
    setProgress(current => ({ ...current, [key]: change(current[key] ?? { read: false, attempts: 0, correct: false }) }));
  }

  const stats = [
    { label: "Lessons read", value: summary.read, icon: BookOpen },
    { label: "Quizzes mastered", value: summary.mastered, icon: ChartNoAxesCombined },
    { label: "Quiz attempts", value: summary.attempts, icon: GraduationCap },
  ];

  function selectView(next: View) {
    setView(next);
    document.getElementById("main")?.focus();
  }

  return <div className="dashboard">
    <header className="site-header"><div className="page-width topbar">
      <Brand /><div className="header-actions" lang={locale}><LanguagePicker locale={locale} onChange={setLocale} />
      <Link className="button secondary" href="/demo"><LogOut size={16} />{copy.logout}</Link></div>
    </div></header>
    <div className="page-width dashboard-layout">
      <aside className="side-panel">
        <div className="profile"><span aria-hidden="true">{profile.name.split(" ").map(word => word[0]).join("")}</span><div><strong>{profile.name}</strong><small>{profile.detail}</small></div></div>
        <nav aria-label="Dashboard navigation" lang={locale}>{views.filter(item => roleViews[role].includes(item.id)).map(({ id, icon: Icon }) =>
          <button type="button" key={id} aria-current={view === id ? "page" : undefined} onClick={() => selectView(id)}><Icon size={18} />{copy[id]}</button>)}</nav>
        <Link className="text-link switch-profile" href="/demo"><Users size={17} /> Switch demo profile</Link>
      </aside>
      <main id="main" tabIndex={-1} className="dashboard-main">
        <p className="eyebrow uppercase">{role} dashboard · Demo</p>
        <h1 lang={view === "overview" ? "en" : locale}>{view === "overview" ? `Welcome, ${profile.name.split(" ")[0]}!` : copy[view]}</h1>
        {view === "overview" && <p>Fictional demo profiles. Learning activity is shared between demo roles in this browser.</p>}
        {(view === "overview" || view === "progress") && <>
          <div className="stat-grid">{stats.map(({ label, value, icon: Icon }, index) => <article className="panel stat" key={label}><span className={`subject-icon tone-${index}`}><Icon size={21} /></span><strong>{value}</strong><span>{label}</span></article>)}</div>
          {view === "overview" && role === "student" && <section className="resume"><div><p className="eyebrow">CLASS {grade} · {subject.toUpperCase()}</p><h2>{lesson.title}</h2><p>Read the chapter and check what you’ve learned.</p></div><button className="button primary" onClick={() => selectView("subjects")}>Open lesson <ArrowRight size={17} /></button></section>}
          {view === "overview" && role === "teacher" && <section className="panel lesson-panel"><h2>Class 8 demo roster</h2><ul className="record-list">{roster.map(person => <li key={person.name}><strong>{person.name}</strong><span>{person.detail}</span></li>)}</ul><button className="button primary" onClick={() => selectView("subjects")}>Preview lessons <ArrowRight size={17} /></button></section>}
          {view === "overview" && role === "parent" && <section className="panel lesson-panel"><h2>Aarav’s study goals</h2><p>{tasks.filter(task => task.done).length} of {tasks.length} completed.</p><button className="button primary" onClick={() => selectView("planner")}>View study planner <ArrowRight size={17} /></button></section>}
          {view === "progress" && <section className="panel lesson-panel"><h2>{role === "student" ? "Your chapter activity" : "Aarav’s chapter activity"}</h2>
            {Object.keys(progress).length === 0 ? <p>No chapter activity yet.</p> : <ul className="record-list">{grades.flatMap(level => subjects.map(topic => {
              const entry = progress[lessonKey(level, topic)];
              return entry && <li key={lessonKey(level, topic)}><div><strong>{getLesson(level, topic).title}</strong><small>Class {level} · {topic}</small></div><span>{entry.read ? "Read" : "Unread"} · {entry.attempts} {entry.attempts === 1 ? "attempt" : "attempts"}{entry.correct ? " · Mastered" : ""}</span></li>;
            }))}</ul>}
          </section>}
        </>}
        {(view === "subjects" || view === "tutor") && <div className="filters">
          <label><span lang={locale}>{copy.class}</span><select value={grade} onChange={event => setGrade(Number(event.target.value) as Grade)}>{grades.map(level => <option key={level} value={level}>{copy.class} {level}</option>)}</select></label>
          <label><span lang={locale}>{copy.subjects}</span><select value={subject} onChange={event => setSubject(event.target.value as Subject)}>{subjects.map(topic => <option key={topic}>{topic}</option>)}</select></label>
        </div>}
        {view === "subjects" && <>
          <div className="subject-pills" aria-label="Select a subject">{subjects.map((topic, index) => {
            const Icon = subjectIcons[topic];
            return <button key={topic} className={`tone-${index}`} aria-pressed={topic === subject} onClick={() => setSubject(topic)}><Icon size={18} />{topic}</button>;
          })}</div>
          <LessonPanel key={key} grade={grade} subject={subject} read={progress[key]?.read ?? false} preview={role === "teacher"}
            onRead={() => record(entry => ({ ...entry, read: true }))}
            onAttempt={correct => record(entry => ({ ...entry, attempts: entry.attempts + 1, correct: entry.correct || correct }))} />
        </>}
        {view === "planner" && <Planner tasks={tasks} update={setTasks} readOnly={role === "parent"} />}
        {view === "tutor" && <Tutor key={key} grade={grade} subject={subject} />}
      </main>
    </div>
  </div>;
}
