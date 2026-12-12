"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Trash2 } from "lucide-react";
import { SafeMarkdown } from "@/components/safe-markdown";
import { grades, subjects, type Grade, type Role } from "@/lib/catalog";
import { dateKey, newId, type Assignment, type Notice, type School, type Submission } from "@/lib/school";
import type { AcademicSubject, Combination } from "@/lib/academic";
import type { Teaching } from "./academic-workspace";
import { useDemoStore } from "./use-demo-store";

export type Update<T> = (value: T | ((current: T) => T)) => void;
const classOptions = (values: readonly Grade[]) => values.map(level => <option key={level} value={level}>Class {level}</option>);
const subjectOptions = (values: readonly AcademicSubject[]) => values.map(subject => <option key={subject}>{subject}</option>);
const value = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

export function Card({ title, children, icon }: { title: string; children: ReactNode; icon?: ReactNode }) {
  return <section className="panel workspace-card"><h2>{icon}{title}</h2>{children}</section>;
}

export function Assignments({ role, school, grade, submissions, updateSchool, updateSubmissions, compact = false, combination, combinations = [], teaching = [] }: {
  role: Role; school: School; grade: Grade; submissions: Record<string, Submission>;
  updateSchool: Update<School>; updateSubmissions: Update<Record<string, Submission>>; compact?: boolean; combination?: Combination; combinations?: Combination[]; teaching?: Teaching[];
}) {
  const [createQuiz, setCreateQuiz] = useState(false);
  const [error, setError] = useState("");
  const [scope, setScope] = useState("");
  const offerings = combinations.filter(row => teaching.some(item => item.combinationId === row.id && row.subjects.includes(item.subject)));
  const audience = offerings.find(item => item.id === scope);
  const assignedSubjects = audience ? audience.subjects.filter(subject => teaching.some(item => item.combinationId === audience.id && item.subject === subject)) : school.subjects;
  const items = school.assignments
    .filter(item => role === "teacher" ? (!item.combinationId || teaching.some(row => row.combinationId === item.combinationId && row.subject === item.subject)) :
      combination ? item.grade === combination.grade && combination.subjects.includes(item.subject) && (!item.combinationId || item.combinationId === combination.id) :
        !item.combinationId && item.grade === (role === "parent" ? 8 : grade))
    .sort((a, b) => a.due.localeCompare(b.due));
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const item: Assignment = {
      id: newId(), title: value(data, "title"), grade: audience?.grade ?? Number(data.get("grade")) as Grade,
      subject: value(data, "subject") as AcademicSubject, combinationId: audience?.id, due: value(data, "due"), instructions: value(data, "instructions"),
    };
    if (!assignedSubjects.includes(item.subject)) return;
    if (!item.title || !item.instructions) { setError("Enter a title and instructions."); return; }
    if (createQuiz) {
      const question = value(data, "question");
      const options = ["one", "two", "three"].map(key => value(data, key));
      if (!question || options.some(option => !option) || new Set(options).size !== options.length) {
        setError("Enter a question and three distinct options."); return;
      }
      item.quiz = { question, options, answer: Number(data.get("answer")) };
    }
    updateSchool(current => ({ ...current, assignments: [...current.assignments, item] }));
    setError("");
    form.reset();
  }

  return <div className="workspace-stack">
    {role === "teacher" && !compact && <Card title="Create assignment or quiz" icon={<Plus size={20} />}>
      {school.classes.length > 0 && school.subjects.length > 0 ? <form className="editor-form" onSubmit={create}>
        <label>Assignment title<input name="title" required maxLength={80} /></label>
        {offerings.length > 0 && <label>Assignment audience<select value={scope} onChange={event => setScope(event.target.value)}><option value="">Existing class roster</option>
          {offerings.map(row => <option key={row.id} value={row.id}>{row.year} · Class {row.grade} · {row.label}</option>)}</select></label>}
        {!audience && <label>Class<select name="grade" defaultValue={school.classes.includes(8) ? 8 : school.classes[0]}>{classOptions(school.classes)}</select></label>}
        <label>Subject<select key={audience?.id ?? "legacy"} name="subject">{subjectOptions(assignedSubjects)}</select></label>
        <label>Due date<input name="due" required type="date" /></label>
        <label className="wide">Instructions<textarea name="instructions" required maxLength={350} rows={2} /></label>
        <label className="wide check-label"><input type="checkbox" checked={createQuiz} onChange={e => setCreateQuiz(e.target.checked)} /> Include a graded quiz</label>
        {createQuiz && <>
          <label className="wide">Quiz question<input name="question" required maxLength={150} /></label>
          <label>Option 1<input name="one" required maxLength={80} /></label><label>Option 2<input name="two" required maxLength={80} /></label><label>Option 3<input name="three" required maxLength={80} /></label>
          <label>Correct option<select name="answer"><option value="0">Option 1</option><option value="1">Option 2</option><option value="2">Option 3</option></select></label>
        </>}
        <div className="wide"><button className="button primary">Publish assignment</button>{error && <p role="alert">{error}</p>}</div>
      </form> : <p>Activate a class and subject in the administrator workspace to publish an assignment.</p>}
    </Card>}
    <Card title={compact && role === "student" ? "Upcoming assignments" : "Assignment status"} icon={<CalendarDays size={20} />}>
      {(compact ? items.filter(item => !submissions[item.id] && item.due >= dateKey()).slice(0, 3) : items).length ? <ul className="assignment-list">
        {(compact ? items.filter(item => !submissions[item.id] && item.due >= dateKey()).slice(0, 3) : items).map(item => <li key={item.id}>
          <AssignmentItem item={item} role={role} submission={submissions[item.id]} compact={compact}
            submit={result => updateSubmissions(current => ({ ...current, [item.id]: result }))}
            remove={submissions[item.id] ? undefined : () => updateSchool(current => ({ ...current, assignments: current.assignments.filter(entry => entry.id !== item.id) }))} />
        </li>)}
      </ul> : <p>{compact ? "No upcoming assignments for this class." : "No assignments to show."}</p>}
    </Card>
  </div>;
}

function AssignmentItem({ item, role, submission, submit, remove, compact }: {
  item: Assignment; role: Role; submission?: Submission; submit: (submission: Submission) => void; remove?: () => void; compact: boolean;
}) {
  const [selected, setSelected] = useState<number>();
  return <>
    <div className="list-heading"><div><h3>{item.title}</h3><small>Class {item.grade} · {item.subject} · Due {item.due}</small></div>
      <span className="status-chip">{submission ? "Submitted" : item.due < dateKey() ? "Overdue" : "Assigned"}</span></div>
    {!compact && <SafeMarkdown>{item.instructions}</SafeMarkdown>}
    {submission?.correct !== undefined && <p role="status">Quiz result: {submission.correct ? "Correct" : "Needs practice"}</p>}
    {!compact && role === "student" && !submission && (item.quiz ? <form onSubmit={event => {
      event.preventDefault();
      if (selected !== undefined) submit({ date: dateKey(), correct: selected === item.quiz!.answer });
    }}>
      <fieldset><legend>{item.quiz.question}</legend>{item.quiz.options.map((option, index) => <label className="quiz-option" key={option}>
        <input type="radio" name={item.id} checked={selected === index} onChange={() => setSelected(index)} />{option}
      </label>)}</fieldset>
      <button className="button primary" disabled={selected === undefined}>Submit quiz</button>
    </form> : <button className="button secondary" onClick={() => submit({ date: dateKey() })}>Mark assignment complete</button>)}
    {role === "teacher" && item.quiz && <p>Quiz: {item.quiz.question} · Answer: {item.quiz.options[item.quiz.answer]}</p>}
    {role === "teacher" && !compact && remove && <button className="button secondary" onClick={remove}><Trash2 size={15} /> Remove assignment</button>}
  </>;
}

export function Directory({ school, update, teacher = false }: { school: School; update: Update<School>; teacher?: boolean }) {
  const [viewGrade, setViewGrade] = useState<Grade>(8);
  const [error, setError] = useState("");
  const people = school.people.filter(person => !teacher || (person.role === "student" && person.grade === viewGrade));
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = value(data, "name");
    const grade = teacher ? viewGrade : Number(data.get("grade")) as Grade;
    const role = !teacher && data.get("role") === "teacher" ? "teacher" : "student";
    if (!name || school.people.some(person => person.role === role && person.grade === grade && person.name.toLowerCase() === name.toLowerCase())) {
      setError("Enter a unique fictional name for this role and class."); return;
    }
    update(current => ({ ...current, people: [...current.people, { id: newId(), name, grade, role }] }));
    setError("");
    form.reset();
  }

  return <div className="workspace-stack">
    {!teacher && <Card title="Class and subject availability">
      <p>Availability controls the classroom directory and which classes and subjects can receive assignments.</p>
      <div className="directory-toggles">
        <fieldset><legend>Active classes</legend>{grades.map(grade => <label className="check-label" key={grade}><input type="checkbox" checked={school.classes.includes(grade)}
          onChange={({ target }) => update(current => ({ ...current, classes: target.checked ? grades.filter(item => item === grade || current.classes.includes(item)) : current.classes.filter(item => item !== grade) }))} />Class {grade}</label>)}</fieldset>
        <fieldset><legend>Active subjects</legend>{subjects.map(subject => <label className="check-label" key={subject}><input type="checkbox" checked={school.subjects.includes(subject)}
          onChange={({ target }) => update(current => ({ ...current, subjects: target.checked ? subjects.filter(item => item === subject || current.subjects.includes(item)) : current.subjects.filter(item => item !== subject) }))} />{subject}</label>)}</fieldset>
      </div>
    </Card>}
    <Card title={teacher ? "Classroom roster" : "School directory"}>
      {teacher && school.classes.length > 0 && <label className="field-label">Class roster<select value={school.classes.includes(viewGrade) ? viewGrade : ""} onChange={event => setViewGrade(Number(event.target.value) as Grade)}>
        {!school.classes.includes(viewGrade) && <option value="" disabled>Select a class</option>}{classOptions(school.classes)}
      </select></label>}
      {school.classes.length > 0 && (!teacher || school.classes.includes(viewGrade)) && <form className="editor-form" onSubmit={add}>
        <label>Fictional name<input name="name" required maxLength={60} placeholder="e.g. Kavya Joshi" /></label>
        {!teacher && <><label>Role<select name="role"><option value="student">Student</option><option value="teacher">Teacher</option></select></label>
          <label>Assigned class<select name="grade">{classOptions(school.classes)}</select></label></>}
        <div className="wide"><button className="button primary">Add fictional profile</button>{error && <p role="alert">{error}</p>}</div>
      </form>}
      {people.length ? <ul className="record-list">{people.map(person => <li key={person.id}>
        <div><strong>{person.name}</strong><small>Class {person.grade} · {person.role}</small></div>
        {!["aarav", "meera"].includes(person.id) && <button className="icon-button" aria-label={`Remove ${person.name}`} onClick={() => update(current => ({ ...current, people: current.people.filter(item => item.id !== person.id) }))}><Trash2 size={17} /></button>}
      </li>)}</ul> : <p>The selected roster is empty.</p>}
    </Card>
  </div>;
}

export function SchoolLife({ school, role, grade, update, initialSection = "announcements", section: selectedSection, onSectionChange }: {
  school: School; role: Role; grade: Grade; update: Update<School>;
  initialSection?: "announcements" | "calendar" | "timetable" | "notifications";
  section?: "announcements" | "calendar" | "timetable" | "notifications";
  onSectionChange?: (section: "announcements" | "calendar" | "timetable" | "notifications") => void;
}) {
  const [internalSection, setInternalSection] = useState(initialSection);
  const section = selectedSection ?? internalSection;
  const setSection = (next: typeof section) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };
  const [seen, setSeen] = useDemoStore<string[]>(`notifications:${role}`, []);
  const [month, setMonth] = useState(() => new Date());
  const canPublish = role === "admin" || role === "teacher";
  const [timetableGrade, setTimetableGrade] = useState(grade);
  const visibleAssignments = school.assignments.filter(item => canPublish || item.grade === grade);
  const notices = [
    ...school.announcements.map(item => ({ ...item, body: item.body })),
    ...school.events.map(item => ({ ...item, body: `Calendar · ${item.body}` })),
    ...visibleAssignments.map(item => ({ id: item.id, title: item.title, body: `Assignment · Class ${item.grade} · ${item.subject}`, date: item.due })),
  ];
  const unread = notices.filter(item => !seen.includes(item.id)).length;
  const monthPrefix = dateKey(month).slice(0, 7);
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const cells = Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, day) => new Date(month.getFullYear(), month.getMonth(), day + 1));
  const calendarItems = [...school.events, ...visibleAssignments.map(item => ({ id: item.id, title: item.title, body: `Assignment due · ${item.subject}`, date: item.due }))];

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const notice: Notice = { id: newId(), title: value(data, "title"), body: value(data, "body"), date: value(data, "date") || dateKey() };
    if (!notice.title || !notice.body) return;
    const key = section === "calendar" ? "events" : "announcements";
    update(current => ({ ...current, [key]: [...current[key], notice] }));
    if (key === "events") setMonth(new Date(`${notice.date}T12:00:00`));
    form.reset();
  }

  return <div className="workspace-stack">
    <nav aria-label="School life" className="tab-row">
      {([["announcements", "Announcements"], ["calendar", "Academic calendar"], ["timetable", "Timetable"], ["notifications", `Notifications (${unread})`]] as const)
        .map(([key, label]) => <button className="button secondary" aria-pressed={section === key} key={key} onClick={() => setSection(key)}>{label}</button>)}
    </nav>
    {(section === "announcements" || section === "calendar") && canPublish && <Card title={section === "calendar" ? "Add calendar event" : "Publish announcement"}>
      <form className="editor-form" onSubmit={publish} key={section}>
        <label>Title<input name="title" required maxLength={80} /></label>
        {section === "calendar" && <label>Event date<input name="date" type="date" required /></label>}
        <label className="wide">Details<textarea name="body" required maxLength={350} rows={2} /></label>
        <div className="wide"><button className="button primary">Publish</button></div>
      </form>
    </Card>}
    {section === "announcements" && <Card title="School announcements" icon={<Bell size={20} />}><NoticeList items={[...school.announcements].reverse()} /></Card>}
    {section === "calendar" && <Card title="Academic calendar" icon={<CalendarDays size={20} />}>
      <div className="list-heading"><button className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={19} /></button>
        <strong aria-live="polite">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</strong>
        <button className="icon-button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={19} /></button></div>
      <div className="calendar-grid" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <strong key={day}>{day}</strong>)}
        {Array.from({ length: (monthStart.getDay() + 6) % 7 }, (_, index) => <span key={`blank-${index}`} />)}
        {cells.map(day => <span key={dateKey(day)} className={calendarItems.some(event => event.date === dateKey(day)) ? "event-day" : undefined}>{day.getDate()}</span>)}
      </div>
      <NoticeList items={calendarItems.filter(event => event.date.startsWith(monthPrefix)).sort((a, b) => a.date.localeCompare(b.date))} />
    </Card>}
    {section === "timetable" && <Card title={`Class ${timetableGrade} weekly timetable`} icon={<Clock3 size={20} />}>
      <label className="field-label">Timetable class<select value={timetableGrade} onChange={event => setTimetableGrade(Number(event.target.value) as Grade)}>{classOptions(grades)}</select></label>
      <div className="table-scroll"><table><caption>Fictional timetable · India Standard Time</caption><thead><tr><th scope="col">Day</th><th scope="col">9:00 AM</th><th scope="col">10:00 AM</th><th scope="col">11:15 AM</th></tr></thead>
        <tbody>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((day, i) => <tr key={day}><th scope="row">{day}</th>{[i, i + 1, i + 2].map(n => <td key={n}>{subjects[(n + timetableGrade) % subjects.length]}</td>)}</tr>)}</tbody>
      </table></div>
    </Card>}
    {section === "notifications" && <Card title="Notification center" icon={<Bell size={20} />}>
      <button className="button secondary" disabled={!unread} onClick={() => setSeen(notices.map(item => item.id))}>Mark all as read</button>
      <NoticeList items={notices} seen={seen} mark={id => setSeen(current => current.includes(id) ? current : [...current, id])} />
    </Card>}
  </div>;
}

function NoticeList({ items, seen, mark }: { items: Notice[]; seen?: string[]; mark?: (id: string) => void }) {
  return items.length ? <ul className="assignment-list">{items.map(item => <li key={item.id}>
    <div className="list-heading"><h3>{item.title}</h3><time dateTime={item.date}>{item.date}</time></div><p>{item.body}</p>
    {mark && (seen?.includes(item.id) ? <small>Read</small> : <button className="button secondary" onClick={() => mark(item.id)}>Mark as read<span className="sr-only">: {item.title}</span></button>)}
  </li>)}</ul> : <p>No entries for this view.</p>;
}
