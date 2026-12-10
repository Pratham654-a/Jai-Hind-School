"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CalendarClock, ClipboardList, Mic, NotebookPen } from "lucide-react";
import { lessonsFor, type AcademicSubject } from "@/lib/academic";
import type { Role } from "@/lib/catalog";
import type { CommunityGroup } from "@/lib/community";
import type { Locale } from "@/lib/i18n";
import { assignmentKinds, detectSecretaryKind, emptyDraft, localDraft, secretaryKinds, secretaryLabels, secretaryLesson, secretarySafe, validateDraft, type Draft, type SecretaryKind } from "@/lib/secretary";
import { indiaDate, type Calendar, type Context, type Destination, type Evidence, type History, type Homework, type Learner, type Workspace } from "@/lib/secretary-workspace";
import { secretaryCopy } from "./secretary-copy";

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};

function nextAvailableDay(start: string, blocked: string[]) {
  const date = new Date(start + "T00:00:00Z");
  for (let offset = 0; offset < 14; offset++) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.toISOString().slice(0,10);
    if (!blocked.includes(day) && ![0,6].includes(date.getUTCDay())) return day;
  }
}

const fictionalStudent = "learner-demo";
const defaultDestination: Destination = { room: "", combination: "", subject: "", channel: "", student: "", assignment: "", grade: "", period: "weekly" };

async function requestAcademics(input: Record<string, unknown>) {
  const response = await fetch("/api/secretary", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "School action unavailable");
  return result;
}

export function SecretaryWorkspace({ role, workspace, contexts = [], learners = [], channels = [], calendar = [], demo = false, voiceEnabled = demo }: {
  role: Role; workspace: Workspace; contexts?: Context[]; learners?: Learner[]; channels?: CommunityGroup[]; calendar?: Calendar; demo?: boolean; voiceEnabled?: boolean;
}) {
  const router = useRouter();
  const [activeRole, setActiveRole] = useState(role);
  const [localData, setLocalData] = useState(workspace);
  const [demoNotices, setDemoNotices] = useState<{ id: string; title: string; body: string; due: string }[]>([]);
  const [demoQuizzes, setDemoQuizzes] = useState<{ id: string; draft: Draft; selection?: number }[]>([]);
  const data = demo ? localData : workspace;
  const [locale, setLocale] = useState<Locale>("en");
  const c = secretaryCopy[locale];
  const [destination, setDestination] = useState<Destination>(() => {
    const room = contexts[0];
    return { ...defaultDestination, room: room?.id ?? "", combination: room?.scopes[0]?.id ?? "", subject: room?.scopes[0]?.subjects[0] ?? "" };
  });
  const [kind, setKind] = useState<SecretaryKind | "auto">("auto");
  const [instruction, setInstruction] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [draftId, setDraftId] = useState("");
  const [source, setSource] = useState<"local" | "connected">();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [dictating, setDictating] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [response, setResponse] = useState<Record<string, string>>({});
  const room = contexts.find(item => item.id === destination.room);
  const scope = room?.scopes.find(item => item.id === destination.combination) ?? room?.scopes[0];
  const lessonOptions = room && scope ? lessonsFor(room.grade, scope.stream, destination.subject as AcademicSubject) : [];
  const overdue = indiaDate();
  const teacher = activeRole === "teacher";
  const shownHomework = demo && !teacher ? data.homework.filter(item => !item.release || item.release <= overdue) : data.homework;
  const conflictCalendar = [...calendar, ...demoNotices.map(item => ({ date: item.due, title: item.title }))];
  const conflicts = draft?.due ? [...new Set([...conflictCalendar.filter(item => item.date === draft.due).map(item => item.title),
    ...data.homework.filter(item => item.due_date === draft.due && item.classroom_id === destination.room).map(item => item.title)])] : [];
  const candidateDate = draft?.due && conflicts.length ? nextAvailableDay(draft.due, [
    ...conflictCalendar.map(item => item.date), ...data.homework.filter(item => item.classroom_id === destination.room).map(item => item.due_date),
  ]) : undefined;
  useEffect(() => () => recognition.current?.abort(), []);

  function update<K extends keyof Destination>(key: K, value: Destination[K]) {
    setDestination(previous => ({ ...previous, [key]: value }));
  }
  function audio() {
    if (dictating) { recognition.current?.stop(); return; }
    const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Constructor) { setNotice(c.voiceFallback); setFailed(false); return; }
    try {
      const session = new Constructor();
      recognition.current = session;
      session.lang = { en: "en-IN", mr: "mr-IN", hi: "hi-IN" }[locale];
      session.continuous = false; session.interimResults = false;
      session.onresult = event => {
        const transcript = Array.from(event.results).map(result => result[0]?.transcript ?? "").join(" ");
        setInstruction(previous => [previous, transcript].filter(Boolean).join(" ").slice(0, 1300));
      };
      session.onerror = () => { setNotice(c.voiceFallback); setFailed(false); setDictating(false); };
      session.onend = () => { recognition.current = null; setDictating(false); };
      session.start();
      setNotice(""); setDictating(true);
    } catch { setNotice(c.voiceFallback); setFailed(false); }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true); setNotice(""); setFailed(false);
    try { await action(); } catch { setNotice(c.error); setFailed(true); }
    finally { setBusy(false); }
  }

  function revealDraft(value: Draft, type: SecretaryKind, mode?: "local" | "connected") {
    setKind(type); setDraft(value); setSource(mode); setDraftId("");
    requestAnimationFrame(() => reviewHeading.current?.focus());
  }

  async function generate() {
    const type = kind === "auto" ? detectSecretaryKind(instruction) : kind;
    if (!instruction.trim() || !secretarySafe(instruction)) throw new Error("Invalid instruction");
    if (demo) revealDraft(localDraft(type, instruction, locale, lessonOptions.find(item => item.id === lessonId)), type, "local");
    else {
      const result = await requestAcademics({ operation: "generate", ...destination, kind, instruction, locale, lesson: lessonId });
      revealDraft(result.draft, result.kind, result.mode);
    }
  }

  async function evidence() {
    if (!destination.student) throw new Error("Select learner");
    const records: Evidence = demo
      ? { since: overdue, due: 3, completed: 2, assessed: 1, correct: 1, writtenAssessed: 0, averageGrade: null, strengths: ["Mathematics"], review: ["Science"] }
      : await requestAcademics({ operation: "evidence", ...destination });
    const body = [
      records.since, `${c.reportCounts} · ${records.completed}/${records.due}`, `${c.quizCounts} · ${records.correct}/${records.assessed}`,
      records.writtenAssessed ? `${c.written} · ${records.averageGrade}%` : "",
      `${c.strengths} · ${records.strengths.join(", ") || c.noEvidence}`,
      `${c.improve} · ${records.review.join(", ") || c.noEvidence}`, `${c.home} · ${c.homeTip}`,
    ].filter(Boolean).join("\n");
    revealDraft({ ...emptyDraft, title: secretaryLabels[locale].parent, body }, "parent", "local");
  }

  function open(item: History) {
    const values = Object.fromEntries(Object.keys(emptyDraft).map(key => [key, item.payload[key as keyof Draft]])) as Draft;
    revealDraft(values, item.kind);
    setDraftId(item.id);
    setDestination({ ...defaultDestination, ...Object.fromEntries(Object.keys(defaultDestination).filter(key => key !== "room")
      .map(key => [key, item.payload[key as keyof typeof item.payload] ?? defaultDestination[key as keyof Destination]])), room: item.classroom });
  }

  async function save(operation: "propose" | "approve" | "reject") {
    if (kind === "auto" || !draft) return;
    if (operation !== "reject" && !validateDraft(draft)) throw new Error("Invalid draft");
    if (operation === "approve" && ((assignmentKinds.includes(kind) || kind === "reminder") && !draft.due ||
      kind === "quiz" && (!draft.question || new Set([draft.first, draft.second, draft.third].map(option => option.trim().toLowerCase()).filter(Boolean)).size !== 3) ||
      kind === "scheduled" && (!draft.release || draft.release > draft.due || draft.release < overdue) ||
      ["announcement", "reminder"].includes(kind) && !destination.channel ||
      ["parent", "feedback"].includes(kind) && !destination.student)) throw new Error("Review required fields");
    let id = draftId;
    if (!demo) {
      const result = await requestAcademics({ operation, id, kind, draft, ...destination });
      id = result.id ?? id;
      router.refresh();
    } else {
      id ||= crypto.randomUUID();
      const state = operation === "approve" ? "approved" : operation === "reject" ? "rejected" : "pending";
      const payload = { ...destination, ...draft };
      if (operation === "approve" && ["announcement","reminder"].includes(kind)) setDemoNotices(previous => [{ id, title: draft.title, body: draft.body, due: kind === "reminder" ? draft.due : "" }, ...previous]);
      if (operation === "approve" && kind === "quiz") setDemoQuizzes(previous => [{ id, draft }, ...previous]);
      setLocalData(previous => {
        const history = [{ id, kind, classroom: destination.room, payload, state, audit: [
          ...(previous.history.find(item => item.id === id)?.audit ?? []), { state: operation === "propose" ? "proposed" : state, at: new Date().toISOString() },
        ] }, ...previous.history.filter(item => item.id !== id)] satisfies History[];
        if (operation === "approve" && assignmentKinds.includes(kind) && kind !== "quiz") return { ...previous, history, homework: [{
          id, title: draft.title, subject: destination.subject, instructions: draft.body, rubric: draft.rubric, due_date: draft.due,
          classroom_id: destination.room, combination_id: destination.combination, release: draft.release || null, eligible: [{ id: fictionalStudent, name: "Mira Demo" }], work: [],
        }, ...previous.homework] };
        if (operation === "approve" && kind === "parent") return { ...previous, history, reports: [{
          id, title: draft.title, body: draft.body, learner: learners.find(item => item.id === destination.student)?.name ?? "",
          period: destination.period, periodStart: overdue,
        }, ...previous.reports] };
        if (operation === "approve" && kind === "feedback") return { ...previous, history, homework: previous.homework.map(item =>
          item.id !== destination.assignment ? item : { ...item, work: item.work.map(work => work.student !== destination.student ? work :
            { ...work, feedback: draft.body, grade: destination.grade ? Number(destination.grade) : null }) }) };
        return { ...previous, history };
      });
    }
    if (operation === "propose") setDraftId(id);
    else { setDraft(undefined); setDraftId(""); }
    setNotice(c.saved);
  }

  async function submit(item: Homework) {
    const value = response[item.id]?.trim();
    if (!value || !secretarySafe(value)) throw new Error("Invalid response");
    if (demo) setLocalData(previous => ({ ...previous, homework: previous.homework.map(row => row.id !== item.id ? row : {
      ...row, work: [{ student: fictionalStudent, name: "Mira Demo", response: value, grade: null, feedback: null, submitted: overdue }],
    }) }));
    else { await requestAcademics({ operation: "submit", assignment: item.id, response: value }); router.refresh(); }
    setNotice(c.saved);
  }

  function feedback(item: Homework, student: string) {
    const written = item.work.find(work => work.student === student)?.response ?? "";
    const short = written.trim().split(/\s+/).length < 25;
    const suggestion = short ? c.expandFeedback : c.evidenceFeedback;
    setDestination({ ...defaultDestination, room: item.classroom_id, combination: item.combination_id ?? "", subject: item.subject,
      assignment: item.id, student });
    revealDraft({ ...emptyDraft, title: secretaryLabels[locale].feedback, rubric: item.rubric, body: suggestion + "\n\n" + c.feedbackTip + "\n" + c.rubric + " · " + item.rubric }, "feedback", "local");
  }

  function field(key: keyof Draft, label: string, limit?: number, type = "text") {
    return <label>{label}<input type={type} maxLength={limit} value={draft?.[key] ?? ""}
      onChange={event => setDraft(previous => previous && { ...previous, [key]: event.target.value })} /></label>;
  }

  return <div className="workspace-stack secretary-workspace" lang={locale}>
    <header className="workspace-heading"><p className="eyebrow">{demo ? "FICTIONAL DEMO" : "JAI HIND LEARNING"}</p>
      <h1>{teacher ? c.title : activeRole === "student" ? c.homework : c.reports}</h1>{teacher && <p>{c.intro}</p>}
      <div className="editor-form"><label>{c.language}<select value={locale} onChange={event => setLocale(event.target.value as Locale)}>
        <option value="en">English</option><option value="mr">मराठी</option><option value="hi">हिन्दी</option>
      </select></label>{demo && <label>Fictional role<select value={activeRole} onChange={event => {
        recognition.current?.abort(); setActiveRole(event.target.value as Role); setNotice("");
      }}><option value="teacher">Teacher</option><option value="student">Student</option><option value="parent">Parent</option></select></label>}</div>
    </header>

    <div className="secretary-status" role="status" aria-live="polite">{busy ? c.busy : failed ? "" : notice}</div>
    {failed && <p role="alert">{notice}</p>}
    {teacher && <><section className="panel workspace-card">
      <h2><NotebookPen aria-hidden="true" />{c.instruction}</h2>
      {contexts.length ? <form className="editor-form" onSubmit={event => { event.preventDefault(); void run(generate); }}>
        <label>{c.room}<select value={destination.room} onChange={event => {
          const selected = contexts.find(item => item.id === event.target.value);
          setDestination({ ...defaultDestination, room: selected?.id ?? "", combination: selected?.scopes[0]?.id ?? "", subject: selected?.scopes[0]?.subjects[0] ?? "" });
          setLessonId(""); setDraft(undefined); setDraftId("");
        }}>{contexts.map(item => <option key={item.id} value={item.id}>{item.grade} · {item.name}</option>)}</select></label>
        <label>{c.combination}<select value={destination.combination} onChange={event => {
          const selected = room?.scopes.find(item => item.id === event.target.value);
          setDestination(previous => ({ ...previous, combination: event.target.value, subject: selected?.subjects[0] ?? "" })); setLessonId("");
        }}>{room?.scopes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label>{c.subject}<select value={destination.subject} onChange={event => { update("subject", event.target.value); setLessonId(""); }}>
          {scope?.subjects.map(item => <option key={item}>{item}</option>)}</select></label>
        <label>{c.lesson}<select value={lessonId} onChange={event => setLessonId(event.target.value)}>
          <option value="">{c.none}</option>{lessonOptions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <p className="wide">{c.coverage}</p>
        <label>{c.kind}<select value={kind} onChange={event => { setKind(event.target.value as SecretaryKind | "auto"); setDraft(undefined); setDraftId(""); }}>
          <option value="auto">{c.auto}</option>{secretaryKinds.map(item => <option key={item} value={item}>{secretaryLabels[locale][item]}</option>)}</select></label>
        {kind === "parent" && <><label>{c.learner}<select value={destination.student} onChange={event => update("student", event.target.value)}>
          <option value="">{c.none}</option>{learners.filter(item => item.room === destination.room).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label><label>{c.period}<select value={destination.period} onChange={event => update("period", event.target.value === "monthly" ? "monthly" : "weekly")}>
          <option value="weekly">{c.weekly}</option><option value="monthly">{c.monthly}</option></select></label></>}
        <label className="wide">{c.instruction}<textarea rows={3} maxLength={1300} value={instruction} onChange={event => setInstruction(event.target.value)} /></label>
        {voiceEnabled && <p className="wide" id="secretary-voice-notice">{c.voiceNotice}</p>}
        <div className="wide tab-row"><button type="submit" className="button primary" disabled={busy || !instruction.trim()}>{c.generate}</button>
          {voiceEnabled && <button type="button" className="button secondary" aria-describedby="secretary-voice-notice" onClick={audio}><Mic aria-hidden="true" />{dictating ? c.stop : c.voice}</button>}
          {kind === "parent" && <button type="button" className="button secondary" disabled={busy || !destination.student} onClick={() => void run(evidence)}>{c.evidence}</button>}</div>
      </form> : <p>{c.empty}</p>}
    </section>

    {draft && <section className="panel workspace-card"><h2 ref={reviewHeading} tabIndex={-1}><ClipboardList aria-hidden="true" />{c.preview}</h2>
      {source && <p>{source === "connected" ? c.connected : c.local}</p>}
      <div className="editor-form">
        {field("title", c.draftTitle, 80)}
        {kind !== "auto" && (assignmentKinds.includes(kind) || kind === "reminder") && field("due", c.due, undefined, "date")}
        {kind === "scheduled" && field("release", c.release, undefined, "date")}
        {conflicts.length > 0 && <p className="wide"><CalendarClock aria-hidden="true" /> {c.conflict} · {conflicts.join(" · ")}
          {candidateDate && <> <button type="button" className="button secondary" onClick={() => setDraft({ ...draft, due: candidateDate })}>{c.useDate} {candidateDate}</button></>}
        </p>}
        <label className="wide">{c.body}<textarea rows={7} maxLength={1000} value={draft.body} onChange={event => setDraft({ ...draft, body: event.target.value })} /></label>
        {kind !== "quiz" && assignmentKinds.includes(kind) && field("rubric", c.rubric, 700)}
        {kind === "quiz" && <>{field("question", c.question, 200)}{(["first","second","third"] as const).map((key, index) =>
          <label key={key}>{c.option} {index + 1}<input maxLength={120} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
          <label>{c.answer}<select value={draft.answer} onChange={event => setDraft({ ...draft, answer: event.target.value })}>{[0, 1, 2].map(index =>
            <option key={index} value={index}>{index + 1}</option>)}</select></label></>}
        {(kind === "announcement" || kind === "reminder") && <label>{c.channel}<select value={destination.channel} onChange={event => update("channel", event.target.value)}>
          <option value="">{c.none}</option>{channels.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select></label>}
        {kind === "feedback" && <><label>{c.assignment}<select value={destination.assignment} onChange={event => {
          const selected = data.homework.find(item => item.id === event.target.value);
          if (selected) setDestination(previous => ({ ...previous, assignment: selected.id, student: "", combination: selected.combination_id ?? "", subject: selected.subject }));
        }}><option value="">{c.none}</option>{data.homework.filter(item => item.classroom_id === destination.room && item.work.length).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>{c.learner}<select value={destination.student} onChange={event => update("student", event.target.value)}>
            <option value="">{c.none}</option>{data.homework.find(item => item.id === destination.assignment)?.work.map(item => <option key={item.student} value={item.student}>{item.name}</option>)}</select></label>
          <label>{c.grade}<input type="number" min={0} max={100} value={destination.grade} onChange={event => update("grade", event.target.value)} /></label></>}
        <div className="wide tab-row">
          {draftId ? <><button className="button primary" disabled={busy} onClick={() => void run(() => save("approve"))}>{c.approve}</button>
            <button className="button secondary" disabled={busy} onClick={() => void run(() => save("reject"))}>{c.reject}</button></>
            : <button className="button primary" disabled={busy} onClick={() => void run(() => save("propose"))}>{c.save}</button>}
        </div>
      </div></section>}
    <section className="panel workspace-card"><h2>{c.history}</h2>{data.history.length ? <ul className="assignment-list">
      {data.history.map(item => <li key={item.id}><h3>{item.payload.title}</h3><p>{secretaryLabels[locale][item.kind]} · {c[item.state]}</p>
        {item.state === "pending" ? <button className="button secondary" disabled={busy} onClick={() => open(item)}>{c.reviewExisting}</button>
          : <details><summary>{c.preview}</summary><p className="secretary-text">{item.payload.body}</p></details>}
        {!!item.audit?.length && <small>{item.audit.map(log => `${c[log.state as "proposed" | "approved" | "rejected"]} · ${log.at.slice(0, 10)}`).join(" / ")}</small>}
      </li>)}</ul> : <p>{c.empty}</p>}</section></>}

    <section className="panel workspace-card"><h2><BookOpen aria-hidden="true" />{c.homework}</h2>
      {shownHomework.length ? <ul className="assignment-list">{shownHomework.map(item => <li key={item.id}>
        <h3>{item.title}</h3><p>{item.subject} · {item.due_date}{item.release && item.release > overdue ? ` · ${c.scheduled} ${item.release}` :
          !item.work.length && item.due_date < overdue ? ` · ${c.overdue}` : ""}</p>
        <p className="secretary-text">{item.instructions}</p><p>{c.rubric} · {item.rubric}</p>
        {teacher && <p>{c.completion} · {item.work.length}/{item.eligible?.length ?? item.work.length}</p>}
        {activeRole !== "student" && item.eligible?.filter(learner => !item.work.some(work => work.student === learner.id)).map(learner =>
          <p key={learner.id}>{learner.name} · {item.due_date < overdue ? c.overdue : c.pending}</p>)}
        {item.work.map(work => <details key={work.student}><summary>{work.name} · {work.submitted.slice(0,10)}</summary>
          <p className="secretary-text">{work.response}</p>{work.feedback && <p className="secretary-text">{work.feedback}{work.grade !== null && ` · ${work.grade}/100`}</p>}
          {teacher && <button className="button secondary" onClick={() => feedback(item, work.student)}>{c.suggest}</button>}</details>)}
        {activeRole === "student" && !item.work.length && <form className="editor-form" onSubmit={event => { event.preventDefault(); void run(() => submit(item)); }}>
          <label className="wide">{c.response}<textarea required rows={3} maxLength={3000} value={response[item.id] ?? ""}
            onChange={event => setResponse(previous => ({ ...previous, [item.id]: event.target.value }))} /></label>
          <div><button className="button primary" disabled={busy}>{c.submit}</button></div></form>}
      </li>)}</ul> : <p>{c.empty}</p>}
    </section>
    {demo && (demoNotices.length > 0 || demoQuizzes.length > 0) && <section className="panel workspace-card">
      <h2>{c.activities}</h2><ul className="assignment-list">
        {demoNotices.map(item => <li key={item.id}><h3>{item.title}</h3>{item.due && <p>{item.due}</p>}<p className="secretary-text">{item.body}</p></li>)}
        {demoQuizzes.map(item => <li key={item.id}><h3>{item.draft.title}</h3><p>{item.draft.question} · {item.draft.due}</p>
          {item.selection !== undefined ? <p>{item.selection === Number(item.draft.answer) ? c.correct : c.improve}</p> :
            activeRole === "student" && <div className="tab-row">{[item.draft.first,item.draft.second,item.draft.third].map((option,index) =>
              <button className="button secondary" key={option} onClick={() => setDemoQuizzes(previous => previous.map(quiz =>
                quiz.id === item.id ? { ...quiz, selection: index } : quiz))}>{option}</button>)}</div>}
        </li>)}
      </ul></section>}
    {activeRole === "parent" && <section className="panel workspace-card"><h2>{c.reports}</h2>
      {data.reports.length ? <ul className="assignment-list">{data.reports.map(item => <li key={item.id}>
        <h3>{item.title}</h3><p>{item.learner} · {item.period === "monthly" ? c.monthly : c.weekly} · {item.periodStart}</p><p className="secretary-text">{item.body}</p>
      </li>)}</ul> : <p>{c.reportEmpty}</p>}</section>}
    {activeRole === "student" && <section className="panel workspace-card"><h2>{c.gaps}</h2>
      {data.gaps.length ? <ol className="assignment-list">{data.gaps.map((item,index) => {
        const lesson = secretaryLesson(item.grade, item.stream, item.subject, item.lesson_id);
        return <li key={item.lesson_id}><h3>{index + 1}. {lesson?.title ?? item.subject}</h3>
          <p>{c.improve} · {item.missed}/{item.attempts}</p><p>{c.review}</p>{lesson && <details><summary>{c.lesson}</summary>
            <p>{lesson.example}</p><p>{lesson.question.prompt}</p><p>{lesson.question.options.join(" · ")}</p></details>}</li>;
      })}</ol> : <p>{c.notEnough}</p>}</section>}
  </div>;
}
