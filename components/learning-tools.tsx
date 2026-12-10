"use client";

import { useState, type FormEvent } from "react";
import { BookOpen, CalendarDays, Check, CircleHelp, Send, Sparkles, Trash2 } from "lucide-react";
import { getLesson, checkAnswer, type Grade, type Subject } from "@/lib/catalog";
import type { StudyTask } from "@/lib/demo";

export function LessonPanel({ grade, subject, read, onRead, onAttempt, preview }: {
  grade: Grade; subject: Subject; read: boolean; onRead: () => void; onAttempt: (correct: boolean) => void; preview: boolean;
}) {
  const lesson = getLesson(grade, subject);
  const [selected, setSelected] = useState<number>();
  const [submitted, setSubmitted] = useState(false);
  const correct = selected !== undefined && checkAnswer(lesson, selected);

  return <div className="learning-grid">
    <article className="panel lesson-panel">
      <p className="eyebrow"><BookOpen size={16} /> SAMPLE CHAPTER</p>
      <h2>{lesson.title}</h2><p>{lesson.concept}</p>
      <div className="example"><strong>Worked example</strong><p>{lesson.example}</p></div>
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

export function Planner({ tasks, update, readOnly }: {
  tasks: StudyTask[]; update: (change: (current: StudyTask[]) => StudyTask[]) => void; readOnly: boolean;
}) {
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const date = String(data.get("date") ?? "");
    if (!title || !date) return;
    const task = { id: crypto.randomUUID(), title, date, done: false };
    update(current => [...current, task]);
    form.reset();
  }

  return <section className="panel lesson-panel">
    <h2><CalendarDays size={23} /> Study goals</h2>
    {!readOnly && <form className="planner-form" onSubmit={add}>
      <label>Study goal<input name="title" placeholder="Review linear equations" maxLength={100} required /></label>
      <label>Study date<input name="date" type="date" required /></label>
      <button className="button primary">Add goal</button>
    </form>}
    {tasks.length === 0 ? <p>No study goals yet.</p> : <ul className="task-list">{[...tasks].sort((a, b) => a.date.localeCompare(b.date)).map(task =>
      <li key={task.id}>
        {readOnly ? <span>{task.done ? "Completed" : "Planned"}</span> :
          <input type="checkbox" checked={task.done} aria-label={`Complete ${task.title}`} onChange={event => {
            const done = event.target.checked;
            update(current => current.map(item => item.id === task.id ? { ...item, done } : item));
          }} />}
        <strong className={task.done ? "line-through" : ""}>{task.title}</strong><time dateTime={task.date}>{task.date}</time>
        {!readOnly && <button className="icon-button" aria-label={`Remove ${task.title}`} onClick={() => update(current => current.filter(item => item.id !== task.id))}><Trash2 size={17} /></button>}
      </li>)}</ul>}
  </section>;
}

type ChatEntry = { prompt: string; reply: string; mode: string };

export function Tutor({ grade, subject }: { grade: Grade; subject: Subject }) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
        body: JSON.stringify({ question, grade, subject }),
      });
      if (!response.ok) throw new Error("Tutor request failed");
      const result = await response.json() as { reply: string; mode: string };
      setEntries(current => [...current, { prompt: question, ...result }]);
      setPrompt("");
    } catch {
      setError("Couldn’t reach the tutor. Try sending your message again.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel lesson-panel tutor">
    <p className="eyebrow"><Sparkles size={16} /> DEMO AI TUTOR</p>
    <h2>Get help with {subject}</h2><p>Class {grade} · {getLesson(grade, subject).title}. Ask for a hint, an example, or an explanation.</p>
    <div className="chat" aria-live="polite" aria-busy={busy}>{entries.map((entry, index) => <div className="exchange" key={index}>
      <p className="user-message"><strong>You</strong><br />{entry.prompt}</p>
      <p className="tutor-message"><strong>{entry.mode === "demo" ? "Tutor · built-in demo" : "Tutor · configured AI"}</strong><br />{entry.reply}</p>
    </div>)}</div>
    <form className="chat-form" onSubmit={ask}><label htmlFor="question">Your question</label>
      <div><input id="question" value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Can you give me a hint?" maxLength={1000} required disabled={busy} />
      <button className="button primary" disabled={busy || !prompt.trim()}><Send size={17} />{busy ? "Sending…" : "Send"}</button></div>
    </form>
    {error && <p role="alert">{error}</p>}
  </section>;
}
