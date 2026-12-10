"use client";

import { useState, type FormEvent } from "react";
import { Bookmark, BookOpen, GraduationCap, Search, Target } from "lucide-react";
import { academicYears, availableStreams, board, defaultCombinations, lessonsFor, streamSubjects, validCombination, weakLessons,
  type AcademicAttempt, type AcademicLesson, type AcademicSubject, type Combination, type Difficulty, type Enrollment, type Stream } from "@/lib/academic";
import { grades, type Grade, type Role } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { newId } from "@/lib/school";
import { Card, type Update } from "./school-workspace";
import { Tutor } from "./learning-tools";
import { useDemoStore } from "./use-demo-store";

export const academicCopy = {
  en: { curriculum: "Curriculum", enrollment: "Enrollment", year: "Academic year", grade: "Class", stream: "Stream", combination: "Subject combination", search: "Search curriculum", bookmarks: "Bookmarks", prep: "Board exam preparation" },
  mr: { curriculum: "अभ्यासक्रम", enrollment: "नोंदणी", year: "शैक्षणिक वर्ष", grade: "इयत्ता", stream: "शाखा", combination: "विषय संयोजन", search: "अभ्यासक्रम शोधा", bookmarks: "जतन केलेले धडे", prep: "मंडळ परीक्षा तयारी" },
  hi: { curriculum: "पाठ्यक्रम", enrollment: "नामांकन", year: "शैक्षणिक वर्ष", grade: "कक्षा", stream: "संकाय", combination: "विषय संयोजन", search: "पाठ्यक्रम खोजें", bookmarks: "सहेजे गए पाठ", prep: "बोर्ड परीक्षा की तैयारी" },
} satisfies Record<Locale, Record<string, string>>;

export type Teaching = { combinationId: string; subject: AcademicSubject };
export const demoTeaching: Teaching[] = defaultCombinations.filter(item => item.year === academicYears[0] &&
  (item.grade === 8 || item.grade === 11)).flatMap(item => item.subjects.map(subject => ({ combinationId: item.id, subject })));

export function EnrollmentPicker({ combinations, current, locale, onEnroll, onlyPermitted = false }: {
  combinations: Combination[]; current?: Combination; locale: Locale; onEnroll: (id: string) => void | Promise<void>; onlyPermitted?: boolean;
}) {
  const copy = academicCopy[locale];
  const years = [...new Set([...academicYears, ...combinations.map(item => item.year)])].sort();
  const [year, setYear] = useState(current?.year ?? combinations[0]?.year ?? academicYears[0]);
  const allowedGrades = onlyPermitted ? grades.filter(level => combinations.some(item => item.grade === level)) : grades;
  const first = onlyPermitted ? combinations[0] : undefined;
  const [grade, setGrade] = useState<Grade>(current?.grade ?? first?.grade ?? 8);
  const [stream, setStream] = useState<Stream>(current?.stream ?? first?.stream ?? availableStreams(grade)[0]);
  const [selected, setSelected] = useState(current?.id ?? "");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const options = combinations.filter(item => item.grade === grade && item.year === year && item.stream === stream);
  const choice = options.find(item => item.id === selected);
  return <form className="editor-form" onSubmit={async event => {
    event.preventDefault();
    if (!choice || saving) return;
    setSaving(true); setFeedback("");
    try { await onEnroll(choice.id); setFeedback("Enrollment saved."); }
    catch { setFeedback("Enrollment could not be saved. Check your permitted combinations."); }
    finally { setSaving(false); }
  }}>
    <label lang={locale}>{copy.year}<select value={year} onChange={event => setYear(event.target.value as Combination["year"])}>{years.map(item => <option key={item}>{item}</option>)}</select></label>
    <label lang={locale}>{copy.grade}<select value={grade} onChange={event => {
      const next = Number(event.target.value) as Grade;
      setGrade(next); setStream(availableStreams(next)[0]);
    }}>{allowedGrades.map(item => <option key={item}>{item}</option>)}</select></label>
    <label lang={locale}>{copy.stream}<select value={stream} onChange={event => setStream(event.target.value as Stream)}>{availableStreams(grade).map(item => <option key={item}>{item}</option>)}</select></label>
    <label lang={locale}>{copy.combination}<select value={choice?.id ?? ""} onChange={event => setSelected(event.target.value)} required>
      <option value="">Choose a permitted combination</option>{options.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    <div className="wide">{choice ? <p>{choice.subjects.join(" · ")}</p> : <p>{options.length ? "Choose a combination to see its subjects." : "No combination has been configured for this selection."}</p>}</div>
    <div className="wide"><button className="button primary" disabled={!choice || saving}>Save enrollment</button>{feedback && <p role="status">{feedback}</p>}</div>
  </form>;
}

export function CombinationEditor({ combinations, update, teaching, updateTeaching, enrollment }: {
  combinations: Combination[]; update: Update<Combination[]>; teaching: Teaching[]; updateTeaching: Update<Teaching[]>; enrollment: Enrollment | null;
}) {
  const [edit, setEdit] = useState("");
  const [grade, setGrade] = useState<Grade>(11);
  const [stream, setStream] = useState<Stream>("Science");
  const [year, setYear] = useState<Combination["year"]>(academicYears[0]);
  const [label, setLabel] = useState("");
  const [selected, setSelected] = useState<AcademicSubject[]>([]);
  const [notice, setNotice] = useState("");
  const [scope, setScope] = useState("");
  function load(id: string) {
    setEdit(id);
    const item = combinations.find(candidate => candidate.id === id);
    if (!item) { setLabel(""); setSelected([]); return; }
    setGrade(item.grade); setStream(item.stream); setYear(item.year); setLabel(item.label); setSelected(item.subjects);
  }
  function save(event: FormEvent) {
    event.preventDefault();
    const item = { id: edit || newId(), grade, stream, year, label: label.trim(), subjects: selected };
    if (!validCombination(item)) { setNotice("Choose at least two approved subjects and enter a name."); return; }
    update(current => edit ? current.map(previous => previous.id === edit ? item : previous) : [...current, item]);
    setEdit(item.id);
    setNotice("Subject combination saved.");
  }
  const scopeCombination = combinations.find(item => item.id === scope);
  return <div className="workspace-stack">
    <Card title="Configure subject combinations">
      <p>Representative fictional offerings. The school can edit languages and electives within each stream.</p>
      <form className="editor-form" onSubmit={save}>
        <label>Combination to edit<select value={edit} onChange={event => load(event.target.value)}><option value="">Create a new combination</option>
          {combinations.map(item => <option key={item.id} value={item.id}>{item.year} · Class {item.grade} · {item.label}</option>)}</select></label>
        <label>Combination name<input value={label} onChange={event => setLabel(event.target.value)} required maxLength={80} /></label>
        <label>Offering year<input value={year} placeholder="2026–27" disabled={Boolean(edit)} maxLength={7} onChange={event => setYear(event.target.value)} required /></label>
        <label>Offering class<select value={grade} disabled={Boolean(edit)} onChange={event => {
          const next = Number(event.target.value) as Grade; setGrade(next); setStream(availableStreams(next)[0]); setSelected([]);
        }}>{grades.map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Offering stream<select value={stream} disabled={Boolean(edit)} onChange={event => { setStream(event.target.value as Stream); setSelected([]); }}>
          {availableStreams(grade).map(item => <option key={item}>{item}</option>)}</select></label>
        <fieldset className="wide"><legend>Subjects, languages and electives</legend><div className="academic-options">{streamSubjects[stream].map(subject =>
          <label className="check-label" key={subject}><input type="checkbox" checked={selected.includes(subject)} onChange={({ target }) =>
            setSelected(current => target.checked ? [...current, subject] : current.filter(item => item !== subject))} />{subject}</label>)}</div></fieldset>
        <div className="wide tab-row"><button className="button primary">Save combination</button>
          {edit && enrollment?.combinationId !== edit && <button type="button" className="button secondary" onClick={() => {
            update(current => current.filter(item => item.id !== edit)); updateTeaching(current => current.filter(item => item.combinationId !== edit));
            load(""); setNotice("Subject combination removed.");
          }}>Remove combination</button>}</div>
        {notice && <p className="wide" role="status">{notice}</p>}
      </form>
    </Card>
    <Card title="Assign subjects to Meera Kulkarni">
      <label className="field-label">Teaching combination<select value={scope} onChange={event => setScope(event.target.value)}><option value="">Choose a combination</option>
        {combinations.map(item => <option key={item.id} value={item.id}>{item.year} · Class {item.grade} · {item.label}</option>)}</select></label>
      {scopeCombination && <fieldset><legend>Assigned teaching subjects</legend><div className="academic-options">{scopeCombination.subjects.map(subject =>
        <label key={subject} className="check-label"><input type="checkbox" checked={teaching.some(item => item.combinationId === scope && item.subject === subject)}
          onChange={({ target }) => updateTeaching(current => target.checked ? [...current, { combinationId: scope, subject }] :
            current.filter(item => item.combinationId !== scope || item.subject !== subject))} />{subject}</label>)}</div></fieldset>}
    </Card>
  </div>;
}

export function AcademicWorkspace({ role, locale, combinations, enrollment, updateEnrollment, teaching, updateCombinations, updateTeaching, initialMode = "lesson" }: {
  role: Role; locale: Locale; combinations: Combination[]; enrollment: Enrollment | null; updateEnrollment: Update<Enrollment | null>;
  initialMode?: "lesson" | "tutor"; teaching: Teaching[]; updateCombinations: Update<Combination[]>; updateTeaching: Update<Teaching[]>;
}) {
  const [attempts, setAttempts] = useDemoStore<AcademicAttempt[]>("academic-attempts", []);
  const [teacherChoice, setTeacherChoice] = useState("");
  const current = combinations.find(item => item.id === enrollment?.combinationId);
  const choices = combinations.filter(item => teaching.some(scope => scope.combinationId === item.id && item.subjects.includes(scope.subject)));
  const teacherCombination = choices.find(item => item.id === teacherChoice) ?? choices[0];
  if (role === "admin") return <CombinationEditor combinations={combinations} update={updateCombinations} teaching={teaching} updateTeaching={updateTeaching} enrollment={enrollment} />;
  return <div className="workspace-stack">
    <p>{board} · Original samples. Coverage and school offerings are incomplete and unverified.</p>
    {role === "student" && <Card title={academicCopy[locale].enrollment} icon={<GraduationCap size={20} />}>
      {current && <p role="status">Enrolled in Class {current.grade} · {current.stream} · {current.label} · {current.year}</p>}
      <EnrollmentPicker key={current?.id} combinations={combinations} current={current} locale={locale} onEnroll={id => updateEnrollment({ combinationId: id })} />
    </Card>}
    {role === "teacher" && <Card title="Assigned curriculum">
      {choices.length === 0 ? <p>No assigned combinations.</p> : <label className="field-label">Assigned combination<select value={teacherCombination.id} onChange={event => setTeacherChoice(event.target.value)}>
        {choices.map(item => <option key={item.id} value={item.id}>{item.year} · Class {item.grade} · {item.stream} · {item.label}</option>)}</select></label>}
    </Card>}
    {role === "parent" && <Card title="Enrolled subject performance">
      {current ? <AcademicProgress combination={current} attempts={attempts} /> : <p>The fictional learner has not selected a subject combination.</p>}
    </Card>}
    {role === "teacher" && teacherCombination && <CurriculumLibrary key={teacherCombination.id} combination={{
      ...teacherCombination, subjects: teacherCombination.subjects.filter(subject => teaching.some(item => item.combinationId === teacherCombination.id && item.subject === subject)),
    }} locale={locale} attempts={attempts} readOnly />}
    {role === "student" && current && <CurriculumLibrary key={current.id} combination={current} locale={locale} attempts={attempts} initialMode={initialMode}
      saveAttempt={attempt => setAttempts(items => [...items, { ...attempt, combinationId: current.id }])} />}
  </div>;
}

export function AcademicProgress({ combination, attempts }: { combination: Combination; attempts: AcademicAttempt[] }) {
  return <><p>Class {combination.grade} · {combination.stream} · {combination.label}</p><ul className="record-list">{combination.subjects.map(subject => {
    const ids = new Set(lessonsFor(combination.grade, combination.stream, subject).map(item => item.id));
    const rows = attempts.filter(item => (!item.combinationId || item.combinationId === combination.id) && ids.has(item.lessonId));
    return <li key={subject}><strong>{subject}</strong><span>{rows.length ? `${rows.filter(item => item.correct).length} correct of ${rows.length} attempts` : "No attempts yet"}</span></li>;
  })}</ul></>;
}

export function CurriculumLibrary({ combination, locale, attempts, saveAttempt, readOnly = false, schoolSession = false, liveAvailable = false, initialMode = "lesson", savedLessons, savedMocks, saveBookmark, saveMock }: {
  combination: Combination; locale: Locale; attempts: AcademicAttempt[]; initialMode?: "lesson" | "tutor";
  saveAttempt?: (attempt: AcademicAttempt, option: number) => void | Promise<void>; readOnly?: boolean; schoolSession?: boolean; liveAvailable?: boolean;
  savedLessons?: string[]; savedMocks?: { score: number; total: number }[];
  saveBookmark?: (lesson: string, saved: boolean) => Promise<void>;
  saveMock?: (answers: Record<string, number>) => Promise<void>;
}) {
  const [subject, setSubject] = useState<AcademicSubject | "">("");
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [onlySaved, setOnlySaved] = useState(false);
  const [active, setActive] = useState("");
  const [mode, setMode] = useState<"lesson" | "exam" | "tutor">(initialMode);
  const [bookmarks, setBookmarks] = useDemoStore<string[]>(schoolSession ? "school-academic-bookmarks" : "academic-bookmarks", []);
  const [examResults, setExamResults] = useDemoStore<{ combinationId: string; score: number; total: number }[]>(schoolSession ? "school-academic-exams" : "academic-exams", []);
  const [bookmarkError, setBookmarkError] = useState(false);
  const visibleBookmarks = schoolSession ? savedLessons ?? [] : bookmarks;
  const results = schoolSession ? savedMocks ?? [] : examResults.filter(result => result.combinationId === combination.id);
  async function toggleBookmark(id: string) {
    setBookmarkError(false);
    if (!schoolSession) { setBookmarks(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]); return; }
    try { await saveBookmark?.(id, !visibleBookmarks.includes(id)); }
    catch { setBookmarkError(true); }
  }
  const copy = academicCopy[locale];
  const lessons = combination.subjects.flatMap(name => lessonsFor(combination.grade, combination.stream, name));
  const visible = lessons.filter(item => (!subject || subject === item.subject) && (!difficulty || difficulty === item.difficulty) &&
    (!onlySaved || visibleBookmarks.includes(item.id)) &&
    `${item.subject} ${item.chapter} ${item.topic} ${item.title}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const selected = visible.find(item => item.id === active) ?? visible[0];
  const weak = weakLessons(lessons, attempts.filter(item => !item.combinationId || item.combinationId === combination.id));
  const examType = combination.grade === 10 ? "SSC" : combination.grade === 12 ? "HSC" : null;
  function open(id: string) { setMode("lesson"); setSubject(""); setQuery(""); setDifficulty(""); setOnlySaved(false); setActive(id); }
  return <div className="workspace-stack">
    <Card title={`Class ${combination.grade} · ${combination.stream} · ${combination.label}`} icon={<BookOpen size={20} />}>
      <div className="tab-row" aria-label="Learning tools">
        <button type="button" className="button secondary" aria-pressed={mode === "lesson"} onClick={() => setMode("lesson")}>Chapters</button>
        {examType && <button type="button" lang={locale} className="button secondary" aria-pressed={mode === "exam"} onClick={() => setMode("exam")}>{examType} · {copy.prep}</button>}
        {!readOnly && <button type="button" className="button secondary" aria-pressed={mode === "tutor"} onClick={() => setMode("tutor")}>Chapter tutor</button>}
      </div>
      {mode !== "exam" && <div className="editor-form">
        <label lang={locale}>{copy.search}<input value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label>Filter by subject<select value={subject} onChange={event => setSubject(event.target.value as AcademicSubject | "")}><option value="">All enrolled subjects</option>
          {combination.subjects.map(name => <option key={name}>{name}</option>)}</select></label>
        <label>Difficulty<select value={difficulty} onChange={event => setDifficulty(event.target.value as Difficulty | "")}><option value="">All levels</option><option>Foundation</option><option>Exam practice</option></select></label>
        {!readOnly && <label lang={locale} className="check-label"><input type="checkbox" checked={onlySaved} onChange={event => setOnlySaved(event.target.checked)} />{copy.bookmarks}</label>}
        {visible.length ? <label className="wide">Chapter and topic<select value={selected.id} onChange={event => setActive(event.target.value)}>
          {visible.map(item => <option key={item.id} value={item.id}>{item.subject} · {item.chapter} · {item.topic}</option>)}</select></label> : <p className="wide">No chapters match these filters.</p>}
      </div>}
    </Card>
    {bookmarkError && <p role="alert">The bookmark could not be saved.</p>}
    {mode === "lesson" && selected && <AcademicLessonCard key={selected.id} lesson={selected}
      saved={visibleBookmarks.includes(selected.id)} readOnly={readOnly}
      bookmark={() => void toggleBookmark(selected.id)}
      saveAttempt={saveAttempt} />}
    {mode === "tutor" && selected && <Tutor key={selected.id} grade={combination.grade} subject={selected.subject} topic={0} locale={locale} liveAvailable={liveAvailable}
      schoolSession={schoolSession} academic={{ stream: combination.stream, lessonId: selected.id }} />}
    {mode === "exam" && examType && <PracticeExam key={combination.id} title={examType} lessons={lessons} results={results}
      save={async (score, total, answers) => {
        if (schoolSession) await saveMock?.(answers);
        else setExamResults(current => [...current, { combinationId: combination.id, score, total }]);
      }} readOnly={readOnly} />}
    {!readOnly && mode === "lesson" && <Card title="Targeted practice" icon={<Target size={20} />}>
      {weak.length ? <ul className="record-list">{weak.map(item => <li key={item.id}><strong>{item.chapter}</strong><button type="button" className="button secondary" onClick={() => open(item.id)}>Review {item.topic}</button></li>)}</ul> : <p>Missed questions appear here for review. A correct retry clears the recommendation.</p>}
    </Card>}
    {!readOnly && <Card title="Subject progress"><AcademicProgress combination={combination} attempts={attempts} /></Card>}
  </div>;
}

function AcademicLessonCard({ lesson, saved, readOnly, bookmark, saveAttempt }: {
  lesson: AcademicLesson; saved: boolean; readOnly: boolean; bookmark: () => void;
  saveAttempt?: (attempt: AcademicAttempt, option: number) => void | Promise<void>;
}) {
  const [option, setOption] = useState<number>();
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (option === undefined || busy) return;
    setBusy(true);
    setError(false);
    try {
      await saveAttempt?.({ lessonId: lesson.id, correct: option === lesson.question.answer }, option);
      setSubmitted(true);
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <Card title={lesson.title}>
    <p>{lesson.difficulty} · {lesson.topic}</p><p>{lesson.concept}</p><p className="example">{lesson.example}</p>
    <details className="revision"><summary>Revision notes</summary><p>{lesson.revision}</p></details>
    {lesson.activity && <details className="revision"><summary>{lesson.activity.type} practice</summary><p>{lesson.activity.prompt}</p>
      <label className="academic-draft">Your practice draft<textarea rows={4} maxLength={1500} placeholder="Use fictional or sample details." /></label>
      <details className="revision"><summary>Model response</summary><p>{lesson.activity.model}</p></details></details>}
    {!readOnly && <button type="button" className="button secondary" aria-pressed={saved} onClick={bookmark}><Bookmark size={16} /> {saved ? "Remove bookmark" : "Bookmark lesson"}</button>}
    <form className="chapter-path" onSubmit={submit}>
      <fieldset disabled={submitted || busy}><legend>{lesson.question.prompt}</legend>{lesson.question.options.map((answer, index) =>
        <label key={answer} className="quiz-option"><input type="radio" name="academic-answer" checked={option === index} onChange={() => setOption(index)} required />{answer}</label>)}</fieldset>
      {submitted ? <><p className="feedback" role="status">{option === lesson.question.answer ? "Correct." : "Keep practicing."} {lesson.question.explanation}</p>
        <button type="button" className="button secondary" onClick={() => { setSubmitted(false); setOption(undefined); }}>Try again</button></>
        : <button className="button primary" disabled={option === undefined || busy}>Check curriculum answer</button>}
      {error && <p role="alert">Your attempt couldn’t be saved. Try again.</p>}
    </form>
  </Card>;
}

function PracticeExam({ title, lessons, results, save, readOnly }: {
  title: string; lessons: AcademicLesson[]; results: { score: number; total: number }[];
  save: (score: number, total: number, answers: Record<string, number>) => Promise<void>; readOnly: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [graded, setGraded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const questions = lessons.filter(item => item.difficulty === "Foundation");
  const score = questions.filter(item => answers[item.id] === item.question.answer).length;
  const latest = results.at(-1);
  return <Card title={`${title} original mini mock examination`} icon={<Search size={20} />}>
    <p>One question per subject in the selected combination. This is a practice sampler with its own format and marking.</p>
    {!readOnly && <p>Completed mocks: {results.length}{latest ? ` · Latest: ${latest.score}/${latest.total} · Best accuracy: ${Math.round(Math.max(...results.map(item => item.score / item.total)) * 100)}%` : ""}</p>}
    <details className="revision"><summary>Mock exam revision notes</summary><ul className="record-list">{questions.map(item => <li key={item.id}><strong>{item.subject}</strong><span>{item.revision}</span></li>)}</ul></details>
    <form onSubmit={async event => {
      event.preventDefault();
      if (graded || busy || !questions.every(item => answers[item.id] !== undefined)) return;
      setBusy(true); setError(false);
      try { if (!readOnly) await save(score, questions.length, answers); setGraded(true); }
      catch { setError(true); } finally { setBusy(false); }
    }}>
      {questions.map(item => <fieldset className="chapter-path" key={item.id} disabled={graded || busy}><legend>{item.subject} · {item.question.prompt}</legend>
        {item.question.options.map((option, index) => <label className="quiz-option" key={option}><input type="radio" name={item.id}
          checked={answers[item.id] === index} required onChange={() => setAnswers(previous => ({ ...previous, [item.id]: index }))} />{option}</label>)}
        {graded && <p>{answers[item.id] === item.question.answer ? "Correct." : "Review this topic."} {item.question.explanation}</p>}</fieldset>)}
      {graded ? <><p role="status">Mock score: {score}/{questions.length}</p><button type="button" className="button secondary" onClick={() => { setGraded(false); setAnswers({}); }}>Retake mock</button></>
        : <button className="button primary" disabled={!questions.length || busy}>Submit mock</button>}
      {error && <p role="alert">The mock result could not be saved.</p>}
    </form>
  </Card>;
}
