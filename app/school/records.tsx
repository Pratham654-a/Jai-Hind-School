"use client";

import Link from "next/link";
import { useState } from "react";
import { SafeMarkdown } from "@/components/safe-markdown";
import type { AcademicSubject, Combination } from "@/lib/academic";
import type { Grade } from "@/lib/catalog";
import { grades, subjects } from "@/lib/catalog";
import type { SchoolProfile } from "@/lib/school-auth";
import { manageClass, manageRelationship, manageStudyPlan, publishAnnouncement, publishAssignment, setDivision, submitAssignment } from "./actions";

export type Classroom = { id: string; grade: Grade; name: string; division?: string | null };
export type Membership = { classroom_id: string; profile_id: string; role: "student" | "teacher" };
export type ParentLink = { parent_id: string; student_id: string };
export type Assignment = { id: string; classroom_id: string; title: string; instructions: string; subject: AcademicSubject; due_date: string; combination_id?: string | null; secretary_rubric?: string | null };
export type Quiz = { assignment_id: string; question: string; options: string[] };
export type Submission = { assignment_id: string; student_id: string; submitted_at: string; correct: boolean | null };
export type StudyGoal = { id: string; user_id: string; title: string; study_date: string; done: boolean; subject?: AcademicSubject | null; combination_id?: string | null };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="muted">{children}</p>;
}

export function SchoolClassrooms({ classrooms, people, memberships, links, admin }: {
  classrooms: Classroom[]; people: SchoolProfile[]; memberships: Membership[]; links: ParentLink[]; admin: boolean;
}) {
  const names = new Map(people.map(person => [person.id, person.display_name]));
  return <section className="panel workspace-card" id="classes">
    <h2>Classrooms and relationships</h2>
    {admin && <>
      <form className="editor-form" action={manageClass}>
        <label>Classroom name<input name="name" maxLength={80} required /></label>
        <label>Division label (optional)<input name="division" maxLength={40} /></label>
        <label>Class<select name="grade" defaultValue={8}>{grades.map(grade => <option key={grade} value={grade}>{grade}</option>)}</select></label>
        <div className="wide"><button className="button primary">Create classroom</button></div>
      </form>
      {classrooms.length > 0 && (["teacher", "student"] as const).map(role => {
        const eligible = people.filter(person => person.role === role);
        return eligible.length > 0 && <form className="editor-form" action={manageRelationship} key={role}>
          <input type="hidden" name="type" value={role} />
          <label>Classroom for {role}<select name="first">{classrooms.map(room => <option key={room.id} value={room.id}>Class {room.grade} · {room.name}</option>)}</select></label>
          <label>{role === "teacher" ? "Teacher account" : "Student account"}<select name="second">{eligible.map(person => <option key={person.id} value={person.id}>{person.display_name}</option>)}</select></label>
          <div className="wide"><button className="button secondary">Add {role} to classroom</button></div>
        </form>;
      })}
      {people.some(person => person.role === "parent") && people.some(person => person.role === "student") &&
      <form className="editor-form" action={manageRelationship}>
        <input type="hidden" name="type" value="parent" />
        {(["parent", "student"] as const).map((role, index) => <label key={role}>Linked {role}<select name={index ? "second" : "first"}>
          {people.filter(person => person.role === role).map(person => <option key={person.id} value={person.id}>{person.display_name}</option>)}
        </select></label>)}
        <div className="wide"><button className="button secondary">Link parent and student</button></div>
      </form>}
    </>}
    {classrooms.length ? <ul className="record-list">{classrooms.map(room => <li key={room.id} className="school-room">
      <strong>Class {room.grade} · {room.name}{room.division && ` · Division ${room.division}`}</strong>
      {admin && <form action={setDivision} className="editor-form"><input type="hidden" name="classroom" value={room.id} />
        <label>Division label for {room.name}<input name="division" maxLength={40} defaultValue={room.division ?? ""} /></label>
        <div><button className="button secondary">Save division</button></div></form>}
      {memberships.filter(member => member.classroom_id === room.id).map(member => <div className="list-heading" key={member.profile_id}>
        <span>{names.get(member.profile_id) ?? "Class member"} · {member.role}</span>
        {admin && <RemoveLink type={member.role} first={room.id} second={member.profile_id} label={`${names.get(member.profile_id) ?? "member"} from ${room.name}`} />}
      </div>)}
    </li>)}</ul> : <Empty>No classrooms are available to this account.</Empty>}
    {admin && links.length > 0 && <><h3>Parent links</h3><ul className="record-list">{links.map(link => <li key={`${link.parent_id}:${link.student_id}`}>
      <span>{names.get(link.parent_id)} · {names.get(link.student_id)}</span>
      <RemoveLink type="parent" first={link.parent_id} second={link.student_id} label={`${names.get(link.parent_id)} and ${names.get(link.student_id)}`} />
    </li>)}</ul></>}
  </section>;
}

function RemoveLink({ type, first, second, label }: { type: string; first: string; second: string; label: string }) {
  return <form action={manageRelationship}>
    <input type="hidden" name="type" value={type} /><input type="hidden" name="first" value={first} /><input type="hidden" name="second" value={second} />
    <button className="button secondary" name="operation" value="remove" aria-label={`Remove link: ${label}`}>Remove link</button>
  </form>;
}

export function SchoolAssignments({ classrooms, assignments, quizzes, submissions, people, profile, offerings = [] }: {
  classrooms: Classroom[]; assignments: Assignment[]; quizzes: Quiz[]; submissions: Submission[];
  people: SchoolProfile[]; profile: SchoolProfile; offerings?: Combination[];
}) {
  const staff = profile.role === "teacher" || profile.role === "admin";
  const [choice, setChoice] = useState("");
  const selected = offerings.find(row => row.id === choice);
  const assignable = selected ? classrooms.filter(room => room.grade === selected.grade) : classrooms;
  return <section className="panel workspace-card" id="assignments">
    <h2>School assignments and quizzes</h2>
    {staff && classrooms.length > 0 && <form className="editor-form" action={publishAssignment}>
      <label>Assignment title<input name="title" required maxLength={80} /></label>
      {offerings.length > 0 && <label>Assignment combination<select name="combination" value={choice} onChange={event => setChoice(event.target.value)}>
        <option value="">Existing classroom assignment</option>{offerings.map(row => <option value={row.id} key={row.id}>{row.year} · {row.grade} · {row.label}</option>)}</select></label>}
      <label>Classroom<select key={choice} name="classroom" required>{assignable.map(room => <option key={room.id} value={room.id}>Class {room.grade} · {room.name}</option>)}</select></label>
      <label>Subject<select key={choice} name="subject" required>{(selected?.subjects ?? subjects).map(subject => <option key={subject}>{subject}</option>)}</select></label>
      <label>Due date<input name="due" type="date" required /></label>
      <label className="wide">Instructions<textarea name="instructions" required maxLength={1000} rows={2} /></label>
      <details className="wide revision"><summary>Add an optional graded quiz</summary>
        <div className="editor-form">
          <label className="wide">Quiz question<input name="question" maxLength={200} /></label>
          {[1, 2, 3].map(n => <label key={n}>Option {n}<input name={`option${n}`} maxLength={120} /></label>)}
          <label>Correct answer<select name="answer">{[0, 1, 2].map(n => <option key={n} value={n}>Option {n + 1}</option>)}</select></label>
        </div>
      </details>
      <div className="wide"><button className="button primary" disabled={!assignable.length}>Publish assignment</button></div>
    </form>}
    {assignments.length ? <ul className="assignment-list">{assignments.map(item => {
      const results = submissions.filter(entry => entry.assignment_id === item.id);
      const quiz = quizzes.find(entry => entry.assignment_id === item.id);
      const classroom = classrooms.find(room => room.id === item.classroom_id);
      return <li key={item.id}>
        <h3>{item.title}</h3><small>{classroom?.name} · {item.subject} · Due {item.due_date}</small><SafeMarkdown>{item.instructions}</SafeMarkdown>
        {results.map(entry => <p key={entry.student_id}><strong>{entry.student_id === profile.id ? "Your submission" : people.find(person => person.id === entry.student_id)?.display_name ?? "Student submission"}</strong> · {entry.submitted_at.slice(0, 10)} · {entry.correct === null ? "Completed" : entry.correct ? "Correct" : "Needs practice"}</p>)}
        {item.secretary_rubric && <Link href="/school/secretary">Open homework workspace</Link>}
        {profile.role === "student" && !results.length && !item.secretary_rubric && <form action={submitAssignment}>
          <input type="hidden" name="assignment" value={item.id} />
          {quiz && <fieldset><legend>{quiz.question}</legend>{quiz.options.map((option, index) =>
            <label className="quiz-option" key={index}><input type="radio" name="option" value={index} required />{option}</label>)}</fieldset>}
          <button className="button secondary">{quiz ? "Submit quiz" : "Mark assignment complete"}</button>
        </form>}
        {staff && quiz && <p>Quiz question: {quiz.question}</p>}
        {!results.length && profile.role !== "student" && <p>No visible submissions yet.</p>}
      </li>;
    })}</ul> : <Empty>No assignments are available to this account.</Empty>}
  </section>;
}

export function SchoolPlans({ goals, profile, people, combination }: { goals: StudyGoal[]; profile: SchoolProfile; people: SchoolProfile[]; combination?: Combination }) {
  const student = profile.role === "student";
  return <section className="panel workspace-card" id="plans"><h2>Study plans</h2>
    {student && <form className="editor-form" action={manageStudyPlan}>
      <label>Study goal<input name="title" required maxLength={100} /></label>
      <label>Study date<input name="date" type="date" required /></label>
      {combination && <><input type="hidden" name="combination" value={combination.id} /><label>Study subject<select name="subject" required>
        {combination.subjects.map(item => <option key={item}>{item}</option>)}</select></label></>}
      <div className="wide"><button className="button primary" name="operation" value="add">Add study goal</button></div>
    </form>}
    {goals.length ? <ul className="record-list">{goals.map(goal => <li key={goal.id}>
      <div><strong>{goal.title}</strong><small>{!student && people.find(person => person.id === goal.user_id)?.display_name} · {goal.study_date}{goal.subject && ` · ${goal.subject}`} · {goal.done ? "Completed" : "Planned"}</small></div>
      {student && <form className="tab-row" action={manageStudyPlan}>
        <input type="hidden" name="id" value={goal.id} /><button className="button secondary" name="operation" value={goal.done ? "reopen" : "complete"}>{goal.done ? "Reopen" : "Complete"}</button>
        <button className="button secondary" name="operation" value="remove" aria-label={`Remove ${goal.title}`}>Remove</button>
      </form>}
    </li>)}</ul> : <Empty>No study goals are available.</Empty>}
  </section>;
}

export function SchoolAnnouncements({ items, staff }: { items: { id: string; title: string; body: string; created_at: string }[]; staff: boolean }) {
  return <section className="panel workspace-card" id="announcements"><h2>School announcements</h2>
    {staff && <form className="editor-form" action={publishAnnouncement}>
      <label>Announcement title<input name="title" required maxLength={80} /></label>
      <label className="wide">Announcement details<textarea name="body" required maxLength={1000} rows={2} /></label>
      <div className="wide"><button className="button primary">Publish announcement</button></div>
    </form>}
    {items.length ? <ul className="assignment-list">{items.map(item => <li key={item.id}><h3>{item.title}</h3><p>{item.body}</p><small>{item.created_at.slice(0, 10)}</small></li>)}</ul> : <Empty>No announcements have been published.</Empty>}
  </section>;
}
