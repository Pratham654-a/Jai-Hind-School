"use client";

import { useState } from "react";
import { academicYears, availableStreams, defaultCombinations, streamSubjects, type AcademicAttempt, type AcademicSubject, type Combination, type Stream } from "@/lib/academic";
import { grades, type Grade } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import type { SchoolProfile } from "@/lib/school-auth";
import { AcademicProgress, CurriculumLibrary, EnrollmentPicker } from "@/components/academic-workspace";
import { changeAcademicTeaching, saveAcademicAttempt, saveAcademicBookmark, saveAcademicCombination, saveAcademicMock, selectAcademicEnrollment } from "./actions";

export type SchoolEnrollment = { student_id: string; combination_id: string };
export type SchoolTeaching = { teacher_id: string; combination_id: string; subject: AcademicSubject };
export type SchoolAttempt = { id: string; student_id: string; combination_id: string; lesson_id: string; correct: boolean };
export type SchoolBookmark = { combination_id: string; lesson_id: string };
export type SchoolMock = { student_id: string; combination_id: string; score: number; total: number };

export function SchoolAcademic({ profile, people, combinations, enrollments, teaching, attempts, bookmarks, mocks, locale, liveAvailable }: {
  profile: SchoolProfile; people: SchoolProfile[]; combinations: Combination[]; enrollments: SchoolEnrollment[];
  teaching: SchoolTeaching[]; attempts: SchoolAttempt[]; bookmarks: SchoolBookmark[]; mocks: SchoolMock[]; locale: Locale; liveAvailable: boolean;
}) {
  const [chosen, setChosen] = useState("");
  const current = combinations.find(row => row.id === enrollments.find(item => item.student_id === profile.id)?.combination_id);
  const available = combinations.filter(row => teaching.some(item => item.combination_id === row.id && item.teacher_id === profile.id));
  const teacherChoice = available.find(item => item.id === chosen) ?? available[0];
  const attemptsFor = (id: string, student?: string): AcademicAttempt[] => attempts.filter(row => row.combination_id === id && (!student || student === row.student_id))
    .map(row => ({ lessonId: row.lesson_id, correct: row.correct }));
  return <section id="academic" className="workspace-stack">
    <header className="panel workspace-card"><h2>Stream curriculum</h2><p>Maharashtra State Board · Original practice samples. Coverage and offerings are incomplete and unverified.</p></header>
    {profile.role === "admin" && <AcademicAdmin combinations={combinations} people={people} teaching={teaching} />}
    {profile.role === "student" && <section className="panel workspace-card">
      <h2>School enrollment</h2>
      {current && <p role="status">Enrolled in Class {current.grade} · {current.stream} · {current.label}</p>}
      {combinations.length > 0 ? <EnrollmentPicker key={current?.id ?? combinations[0].id} combinations={combinations}
        current={current} locale={locale} onlyPermitted onEnroll={selectAcademicEnrollment} /> : <p>Ask the administrator to configure an offering for one of your assigned classrooms.</p>}
    </section>}
    {profile.role === "student" && current && <CurriculumLibrary key={current.id} combination={current} locale={locale} attempts={attemptsFor(current.id, profile.id)}
      schoolSession liveAvailable={liveAvailable}
      savedLessons={bookmarks.filter(row => row.combination_id === current.id).map(row => row.lesson_id)}
      savedMocks={mocks.filter(row => row.combination_id === current.id && row.student_id === profile.id)}
      saveAttempt={(attempt, option) => saveAcademicAttempt(current.id, attempt.lessonId, option)}
      saveBookmark={(lesson, saved) => saveAcademicBookmark(current.id, lesson, saved)}
      saveMock={answers => saveAcademicMock(current.id, answers)} />}
    {profile.role === "teacher" && <section className="panel workspace-card"><h2>Assigned classes, streams and subjects</h2>
      {teacherChoice ? <label className="field-label">Assigned combination<select value={teacherChoice.id} onChange={e => setChosen(e.target.value)}>
        {available.map(row => <option key={row.id} value={row.id}>{row.year} · Class {row.grade} · {row.stream} · {row.label}</option>)}</select></label> :
        <p>No stream subjects have been assigned to this account.</p>}
    </section>}
    {profile.role === "teacher" && teacherChoice && <>
      <CurriculumLibrary key={teacherChoice.id} combination={{ ...teacherChoice, subjects: teacherChoice.subjects.filter(subject => teaching.some(row =>
        row.teacher_id === profile.id && row.combination_id === teacherChoice.id && row.subject === subject)) }}
        locale={locale} attempts={attemptsFor(teacherChoice.id)} readOnly schoolSession />
      <section className="panel workspace-card"><h2>Assigned subject practice</h2>
        {attemptsFor(teacherChoice.id).length ? <AcademicProgress combination={{ ...teacherChoice, subjects: teacherChoice.subjects.filter(subject =>
          teaching.some(row => row.teacher_id === profile.id && row.combination_id === teacherChoice.id && row.subject === subject)) }} attempts={attemptsFor(teacherChoice.id)} /> :
          <p>No visible attempts for your assigned subjects.</p>}
      </section>
    </>}
    {profile.role === "parent" && <section className="panel workspace-card"><h2>Enrolled subject performance</h2>
      {!enrollments.length && <p>Linked learners have no stream enrollment yet.</p>}
      {enrollments.map(row => {
        const combination = combinations.find(item => item.id === row.combination_id);
        return combination && <div key={row.student_id}><h3>{people.find(item => item.id === row.student_id)?.display_name ?? "Linked learner"}</h3>
          <AcademicProgress combination={combination} attempts={attemptsFor(combination.id, row.student_id)} />
          <p>Board mini mocks completed: {mocks.filter(mock => mock.student_id === row.student_id && mock.combination_id === combination.id).length}</p>
        </div>;
      })}
    </section>}
  </section>;
}

function AcademicAdmin({ combinations, people, teaching }: { combinations: Combination[]; people: SchoolProfile[]; teaching: SchoolTeaching[] }) {
  const [editing, setEditing] = useState("");
  const [preset, setPreset] = useState("");
  const [scope, setScope] = useState("");
  const row = combinations.find(item => item.id === editing);
  const template = row ?? defaultCombinations.find(item => item.id === preset);
  const teachers = people.filter(person => person.role === "teacher");
  const audience = combinations.find(item => item.id === scope);
  return <div className="workspace-stack">
    <section className="panel workspace-card"><h2>School subject combinations</h2>
      <div className="editor-form">
        <label>Offering to edit<select value={editing} onChange={event => setEditing(event.target.value)}><option value="">New offering</option>
          {combinations.map(item => <option key={item.id} value={item.id}>{item.year} · {item.grade} · {item.label}</option>)}</select></label>
        {!row && <label>Representative template<select value={preset} onChange={event => setPreset(event.target.value)}><option value="">Start from scratch</option>
          {defaultCombinations.map(item => <option key={item.id} value={item.id}>{item.year} · Class {item.grade} · {item.label}</option>)}</select></label>}
      </div>
      <OfferingForm key={editing || preset} item={template} editing={Boolean(row)} />
    </section>
    <section className="panel workspace-card"><h2>Teacher subject assignments</h2>
      <p>Give the teacher a classroom at this grade before assigning a combination subject.</p>
      <label className="field-label">Teacher scope combination<select value={scope} onChange={event => setScope(event.target.value)}>
        <option value="">Choose an offering</option>{combinations.map(item => <option key={item.id} value={item.id}>{item.year} · {item.grade} · {item.label}</option>)}</select></label>
      {audience && teachers.length > 0 && <form className="editor-form" action={changeAcademicTeaching}>
        <input type="hidden" name="combination" value={audience.id} />
        <label>Teacher<select name="teacher">{teachers.map(item => <option key={item.id} value={item.id}>{item.display_name}</option>)}</select></label>
        <label>Assigned subject<select name="subject">{audience.subjects.map(item => <option key={item}>{item}</option>)}</select></label>
        <div className="wide tab-row"><button className="button primary" name="operation" value="add">Assign teaching subject</button>
          <button className="button secondary" name="operation" value="remove">Remove teaching subject</button></div>
      </form>}
      {!!audience && <ul className="record-list">{teaching.filter(item => item.combination_id === audience.id).map(item =>
        <li key={`${item.teacher_id}:${item.subject}`}><strong>{teachers.find(person => person.id === item.teacher_id)?.display_name}</strong><span>{item.subject}</span></li>)}</ul>}
    </section>
  </div>;
}

function OfferingForm({ item, editing }: { item?: Combination; editing: boolean }) {
  const [grade, setGrade] = useState<Grade>(item?.grade ?? 11);
  const [stream, setStream] = useState<Stream>(item?.stream ?? "Science");
  return <form className="editor-form" action={saveAcademicCombination}>
    {editing && <><input type="hidden" name="id" value={item?.id} /><input type="hidden" name="year" value={item?.year} />
      <input type="hidden" name="grade" value={item?.grade} /><input type="hidden" name="stream" value={item?.stream} />
      <p className="wide">{item?.year} · Class {item?.grade} · {item?.stream}</p></>}
    <label>Offering name<input name="label" maxLength={80} defaultValue={item?.label} required /></label>
    {!editing && <><label>Academic year<input name="year" defaultValue={item?.year ?? academicYears[0]} maxLength={7} required /></label>
    <label>Offering class<select name="grade" value={grade} onChange={event => { const next = Number(event.target.value) as Grade; setGrade(next); setStream(availableStreams(next)[0]); }}>
      {grades.map(value => <option key={value}>{value}</option>)}</select></label>
    <label>Offering stream<select name="stream" value={stream} onChange={event => setStream(event.target.value as Stream)}>
      {availableStreams(grade).map(value => <option key={value}>{value}</option>)}</select></label></>}
    <fieldset className="wide" key={stream}><legend>Subjects, languages and electives</legend><div className="academic-options">{streamSubjects[stream].map(subject =>
      <label className="check-label" key={subject}><input name="subjects" type="checkbox" value={subject} defaultChecked={item?.subjects.includes(subject)} />{subject}</label>)}</div></fieldset>
    <div className="wide"><button className="button primary">Save school offering</button></div>
  </form>;
}
