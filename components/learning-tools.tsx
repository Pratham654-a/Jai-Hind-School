"use client";

import { useState, type FormEvent } from "react";
import { BookOpen, CalendarDays, Check, CircleHelp, Send, Sparkles, Trash2 } from "lucide-react";
import { checkAnswer, type Grade, type Subject } from "@/lib/catalog";
import { academicLesson, type AcademicSubject, type Stream } from "@/lib/academic";
import { getChapter } from "@/lib/curriculum";
import { workspaceMessages, type Locale } from "@/lib/i18n";
import { useDemoStore } from "./use-demo-store";
import type { StudyTask } from "@/lib/demo";

export function LessonPanel({ grade, subject, topic, read, onRead, onAttempt, preview }: {
  grade: Grade; subject: Subject; topic: number; read: boolean; onRead: () => void; onAttempt: (correct: boolean) => void; preview: boolean;
}) {
  const current = getChapter(grade, subject).topics[topic];
  const { lesson } = current;
  const [selected, setSelected] = useState<number>();
  const [submitted, setSubmitted] = useState(false);
  const correct = selected !== undefined && checkAnswer(lesson, selected);

  return <div className="learning-grid">
    <article className="panel lesson-panel">
      <p className="eyebrow"><BookOpen size={16} /> SAMPLE CHAPTER</p>
      <h2>{current.title}</h2><p>{lesson.concept}</p>
      <div className="example"><strong>Worked example</strong><p>{lesson.example}</p></div>
      <details className="revision"><summary>Revision notes</summary><ul>{current.revision.map(note => <li key={note}>{note}</li>)}</ul></details>
      {!preview && <button className="button primary" onClick={onRead} disabled={read}><Check size={17} />{read ? "Lesson marked as read" : "Mark lesson as read"}</button>}
    </article>
    <form className="panel lesson-panel" onSubmit={event => {
      event.preventDefault();
      if (selected === undefined || submitted) return;
      setSubmitted(true);
      if (!preview) onAttempt(correct);
    }}>
      <p className="eyebrow"><CircleHelp size={16} /> {preview ? "QUIZ PREVIEW" : "QUICK QUIZ"}</p>
      <fieldset disabled={submitted}><legend>{lesson.question}</legend>
        {lesson.options.map((option, index) => <label className="quiz-option" key={option}><input type="radio" name="answer" checked={selected === index} onChange={() => setSelected(index)} />{option}</label>)}
      </fieldset>
      {submitted ? <><p className="feedback" role="status"><strong>{correct ? "Correct!" : "Keep practicing."}</strong> {lesson.explanation}</p>
        <button type="button" className="button secondary" onClick={() => { setSubmitted(false); setSelected(undefined); }}>Try again</button>
      </> : <button className="button primary" disabled={selected === undefined}>Check answer</button>}
    </form>
  </div>;
}

export function Planner({ tasks, update, readOnly, combination }: {
  tasks: StudyTask[]; update: (change: (current: StudyTask[]) => StudyTask[]) => void; readOnly: boolean; combination?: import("@/lib/academic").Combination;
}) {
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const date = String(data.get("date") ?? "");
    if (!title || !date) return;
    const subject = data.get("subject") as AcademicSubject | null;
    if (combination && (!subject || !combination.subjects.includes(subject))) return;
    const task = { id: crypto.randomUUID(), title, date, done: false, ...(subject && combination && { subject, combinationId: combination.id }) };
    update(current => [...current, task]);
    form.reset();
  }

  return <section className="panel lesson-panel">
    <h2><CalendarDays size={23} /> Study goals</h2>
    {!readOnly && <form className="planner-form" onSubmit={add}>
      <label>Study goal<input name="title" placeholder="Review linear equations" maxLength={100} required /></label>
      <label>Study date<input name="date" type="date" required /></label>
      {combination && <label>Study subject<select name="subject" required>{combination.subjects.map(item => <option key={item}>{item}</option>)}</select></label>}
      <button className="button primary">Add goal</button>
    </form>}
    {tasks.length === 0 ? <p>No study goals yet.</p> : <ul className="task-list">{[...tasks].sort((a, b) => a.date.localeCompare(b.date)).map(task =>
      <li key={task.id}>
        {readOnly ? <span>{task.done ? "Completed" : "Planned"}</span> :
          <input type="checkbox" checked={task.done} aria-label={`Complete ${task.title}`} onChange={event => {
            const done = event.target.checked;
            update(current => current.map(item => item.id === task.id ? { ...item, done } : item));
          }} />}
        <strong className={task.done ? "line-through" : ""}>{task.title}{task.subject && <small> · {task.subject}</small>}</strong><time dateTime={task.date}>{task.date}</time>
        {!readOnly && <button className="icon-button" aria-label={`Remove ${task.title}`} onClick={() => update(current => current.filter(item => item.id !== task.id))}><Trash2 size={17} /></button>}
      </li>)}</ul>}
  </section>;
}

type ChatEntry = { prompt: string; reply: string; mode: "demo" | "ai" | "safety" };

export function Tutor({ grade, subject, topic, locale, liveAvailable, schoolSession = false, academic }: {
  grade: Grade; subject: AcademicSubject; topic: number; locale: Locale; liveAvailable: boolean; schoolSession?: boolean; academic?: { stream: Stream; lessonId: string };
}) {
  const [schoolEntries, setSchoolEntries] = useState<ChatEntry[]>([]);
  const [demoEntries, setDemoEntries] = useDemoStore<ChatEntry[]>(`tutor:${academic?.lessonId ?? `${grade}:${subject}:${topic}`}`, []);
  const [entries, setEntries] = schoolSession ? [schoolEntries, setSchoolEntries] : [demoEntries, setDemoEntries];
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const copy = workspaceMessages[locale];
  const grounded = academic && academicLesson(grade, academic.stream, subject, academic.lessonId);
  const chapter = grounded ? null : getChapter(grade, subject as Subject);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = prompt.trim();
    if (!question || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, grade, subject, topic, locale, live, academic,
          history: live ? entries.filter(entry => entry.mode === "ai").slice(-3).map(({ prompt, reply }) => ({ prompt, reply })) : undefined }),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        setError(failure?.error ?? "Couldn’t reach the tutor. Try sending your message again.");
        return;
      }
      const result = await response.json() as Pick<ChatEntry, "reply" | "mode">;
      setEntries(current => [...current, { prompt: result.mode === "safety" ? "Message hidden for privacy and safety" : question, ...result }].slice(-20));
      setPrompt("");
    } catch {
      setError("Couldn’t reach the tutor. Try sending your message again.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel lesson-panel tutor">
    <p className="eyebrow"><Sparkles size={16} /> {live ? "CONNECTED AI TUTOR" : "BUILT-IN DEMO TUTOR"}</p>
    <h2>Get help with {subject}</h2><p>Class {grade} · {grounded ? `${academic.stream} · ${grounded.chapter} · ${grounded.topic}` : `${chapter?.title}${topic > 0 ? ` · ${chapter?.topics[topic].title}` : ""}`}</p>
    <p className="tutor-privacy">Use fictional details. Keep names, contact details and passwords out of messages. {schoolSession ? "School conversations clear when you leave this page." : "Chapter conversations are saved in this browser."}</p>
    {liveAvailable && <label className="check-label"><input type="checkbox" checked={live} disabled={busy} onChange={event => setLive(event.target.checked)} /> Use the configured live LLM. It receives your question, chapter context and recent live questions.</label>}
    <div className="tab-row" lang={locale} aria-label="Suggested questions">{[copy.hint, copy.example, copy.steps].map(suggestion =>
      <button className="button secondary" key={suggestion} disabled={busy} onClick={() => setPrompt(suggestion)}>{suggestion}</button>)}</div>
    <div className="chat" role="log" aria-label="Conversation history" aria-busy={busy}>{entries.map((entry, index) => <div className="exchange" key={index}>
      <p className="user-message"><strong>You</strong><br />{entry.prompt}</p>
      <p className="tutor-message"><strong>{entry.mode === "demo" ? "Tutor · built-in demo" : entry.mode === "ai" ? "Tutor · configured AI" : "Tutor · safety guidance"}</strong><br />{entry.reply}</p>
    </div>)}</div>
    <form className="chat-form" onSubmit={ask}><label htmlFor="question" lang={locale}>{copy.question}{locale !== "en" && <span lang="en"> · Your question</span>}</label>
      <div><input id="question" value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={copy.hint} maxLength={1000} required disabled={busy} autoComplete="off" />
      <button className="button primary" lang={locale} disabled={busy || !prompt.trim()}><Send size={17} />{busy ? "…" : copy.send}{!busy && locale !== "en" && <span lang="en"> · Send</span>}</button></div>
    </form>
    <button className="button secondary" lang={locale} disabled={busy || !entries.length} onClick={() => setEntries([])}>{copy.clear}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
