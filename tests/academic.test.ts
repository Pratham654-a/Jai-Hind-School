import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { academicYears, availableStreams, defaultCombinations, lessonsFor, streamSubjects, validCombination, weakLessons } from "../lib/academic";
import { grades } from "../lib/catalog";
import { getTutor, parseTutorRequest } from "../lib/tutor";

test("representative hierarchy scopes every grade, stream and combination with original material", () => {
  assert.deepEqual(availableStreams(10), ["General"]);
  assert.deepEqual(availableStreams(12), ["Science", "Commerce", "Arts"]);
  assert.ok(defaultCombinations.every(validCombination));
  assert.deepEqual(defaultCombinations.filter(item => item.grade === 12 && item.year === academicYears[0] && item.stream === "Science").map(item => item.label), ["PCM", "PCB", "PCMB"]);
  assert.equal(new Set(grades.slice(0, 6).map(grade => lessonsFor(grade, "General", "Science")[0].chapter)).size, 6);
  assert.equal(lessonsFor(12, "Commerce", "Physics").length, 0);
  assert.equal(lessonsFor(12, "Science", "Biology")[0].activity?.type, "Practical");
  assert.equal(lessonsFor(12, "Commerce", "Bookkeeping and Accountancy")[0].activity?.type, "Numerical");
  assert.equal(lessonsFor(12, "Arts", "History")[0].activity?.type, "Long answer");
});

test("targeted practice and tutor use the exact validated academic lesson", async () => {
  const items = lessonsFor(12, "Commerce", "Bookkeeping and Accountancy");
  const lesson = items[0];
  assert.deepEqual(weakLessons(items, [{ lessonId: lesson.id, correct: false }]), [lesson]);
  assert.deepEqual(weakLessons(items, [{ lessonId: lesson.id, correct: false }, { lessonId: lesson.id, correct: true }]), []);
  const payload = { grade: 12, subject: lesson.subject, academic: { stream: "Commerce", lessonId: lesson.id }, question: "Explain this" };
  assert.equal(parseTutorRequest({ ...payload, academic: { ...payload.academic, stream: "Science" } }), undefined);
  assert.equal(parseTutorRequest({ ...payload, academic: { ...payload.academic, lessonId: "invented" } }), undefined);
  const request = parseTutorRequest(payload);
  assert.ok(request);
  const reply = await getTutor({}).answer(request);
  assert.match(reply.reply, /Class 12 · Commerce · Reconciling a cash ledger/);
});

const uid = (n: number) => `45000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
test("all three PostgreSQL migrations enforce academic scopes and retain legacy records", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
    grant usage on schema auth to authenticated,anon;`);
  for (const migration of ["202612100001_learning", "202612100002_school_backend", "202612100003_stream_curriculum"]) {
    await db.exec(await readFile(`supabase/migrations/${migration}.sql`, "utf8"));
    if (migration === "202612100001_learning") {
      await db.query("insert into auth.users values($1),($2),($3),($4),($5),($6),($7)", [uid(1),uid(2),uid(3),uid(4),uid(5),uid(6),uid(7)]);
      await db.query("insert into public.study_goals(user_id,title,study_date) values($1,'Legacy goal','2030-01-01')", [uid(3)]);
    }
  }
  const keys = await db.query<{lesson_id: string; correct_option: number}>("select lesson_id, correct_option from school_private.academic_answer_keys");
  const catalog = grades.flatMap(grade => availableStreams(grade).flatMap(stream => streamSubjects[stream].flatMap(subject => lessonsFor(grade, stream, subject))));
  assert.deepEqual(new Map(keys.rows.map(row => [row.lesson_id, row.correct_option])), new Map(catalog.map(item => [item.id, item.question.answer])));
  assert.equal((await db.query("select * from public.study_goals where title='Legacy goal' and combination_id is null")).rows.length, 1);
  await db.query("insert into public.schools values($1,'Fixture A'),($2,'Fixture B')", [uid(10),uid(11)]);
  await db.query(`insert into public.school_profiles values
    ($1,$8,'admin','Administrator'),($2,$8,'teacher','Teacher'),($3,$8,'student','Learner'),($4,$8,'parent','Parent'),
    ($5,$8,'student','Classmate'),($6,$9,'student','Other school'),($7,$8,'parent','Unlinked parent')`,
    Array.from({length:7}, (_, i)=>uid(i+1)).concat(uid(10),uid(11)));
  await db.query("insert into public.classrooms values($1,$3,12,'A'),($2,$4,12,'B')", [uid(20),uid(21),uid(10),uid(11)]);
  await db.query(`insert into public.classroom_members values
    ($1,$3,$4,'teacher'),($1,$3,$5,'student'),($1,$3,$6,'student'),($2,$7,$8,'student')`,
    [uid(10),uid(11),uid(20),uid(2),uid(3),uid(5),uid(21),uid(6)]);
  await db.query("insert into public.parent_students(school_id,parent_id,student_id) values($1,$2,$3)", [uid(10),uid(4),uid(3)]);
  await db.query(`insert into public.academic_combinations(id,school_id,academic_year,grade,stream,label,subjects) values
    ($1,$4,'2026–27',12,'Science','PCM',array['Physics','Mathematics']),($2,$4,'2026–27',12,'Arts','Social sciences',array['History','Psychology']),
    ($3,$5,'2026–27',12,'Science','PCM',array['Physics','Mathematics'])`, [uid(30),uid(31),uid(32),uid(10),uid(11)]);
  const as = <T>(person: number | null, callback: (tx: Transaction) => Promise<T>) => db.transaction(async tx => {
    await tx.exec(person ? "set local role authenticated" : "set local role anon");
    if (person) await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [uid(person)]);
    return callback(tx);
  });
  const deny = (task: Promise<unknown>) => assert.rejects(task, { code: "42501" });
  await deny(as(null, tx => tx.query("select * from public.academic_combinations")));
  await deny(as(3, tx => tx.query("select public.enroll_academic_combination($1)", [uid(32)])));
  await deny(as(4, tx => tx.query("select public.enroll_academic_combination($1)", [uid(30)])));
  await deny(as(3, tx => tx.query("insert into public.academic_enrollments(student_id,school_id,combination_id) values($1,$2,$3)", [uid(3),uid(10),uid(30)])));
  await deny(as(2, tx => tx.query("insert into public.academic_teaching(teacher_id,school_id,combination_id,subject) values($1,$2,$3,'Physics')", [uid(2),uid(10),uid(30)])));
  await as(1, tx => tx.query("insert into public.academic_teaching(teacher_id,school_id,combination_id,subject) values($1,$2,$3,'Physics')", [uid(2),uid(10),uid(30)]));
  await as(3, tx => tx.query("select public.enroll_academic_combination($1)", [uid(30)]));
  await as(5, tx => tx.query("select public.enroll_academic_combination($1)", [uid(31)]));
  assert.equal((await as(4, tx => tx.query("select * from public.academic_combinations"))).rows.length, 1);
  assert.equal((await as(7, tx => tx.query("select * from public.academic_combinations"))).rows.length, 0);
  const physics = "12:Science:Physics:0";
  const maths = "12:Science:Mathematics:0";
  await deny(as(3, tx => tx.query("select public.record_academic_attempt($1,'12:Arts:History:0',0::smallint)", [uid(30)])));
  for (const lesson of [physics,maths]) await as(3, tx => tx.query("select public.record_academic_attempt($1,$2,0::smallint)", [uid(30),lesson]));
  assert.equal((await as(2, tx => tx.query("select * from public.academic_attempts"))).rows.length, 1);
  assert.equal((await as(4, tx => tx.query("select * from public.academic_attempts"))).rows.length, 2);
  assert.equal((await as(7, tx => tx.query("select * from public.academic_attempts"))).rows.length, 0);
  await as(3, tx => tx.query("select public.set_academic_bookmark($1,$2,true)", [uid(30),physics]));
  assert.equal((await as(4, tx => tx.query("select * from public.academic_bookmarks"))).rows.length, 0);
  await assert.rejects(as(3, tx => tx.query("select public.record_academic_mock($1,$2::jsonb)", [uid(30),JSON.stringify({[physics]:0})])), { code: "22023" });
  await as(3, tx => tx.query("select public.record_academic_mock($1,$2::jsonb)", [uid(30),JSON.stringify({[physics]:0,[maths]:1})]));
  assert.equal((await as(4, tx => tx.query("select * from public.academic_mocks"))).rows.length, 1);
  const publish = (subject:string) => as(2, tx => tx.query<{id:string}>(
    "select public.publish_scoped_assignment($1,$2,'Fixture quiz',$3,'2030-01-01','Practice','Question',array['A','B','C'],1::smallint) as id", [uid(20),uid(30),subject]));
  await deny(publish("Mathematics"));
  const assignment = (await publish("Physics")).rows[0].id;
  assert.equal((await as(5, tx => tx.query("select * from public.school_assignments"))).rows.length, 0);
  assert.equal((await as(5, tx => tx.query("select * from public.school_quizzes"))).rows.length, 0);
  await deny(as(5, tx => tx.query("select public.submit_school_assignment($1,1::smallint)", [assignment])));
  await as(3, tx => tx.query("select public.submit_school_assignment($1,1::smallint)", [assignment]));
  await deny(as(3, tx => tx.query("insert into public.study_goals(title,study_date,combination_id,subject) values('Blocked','2030-01-01',$1,'History')", [uid(30)])));
  assert.equal((await as(2, tx => tx.query<{allowed:boolean}>("select public.can_use_academic_tutor(12::smallint,'Science','Mathematics') as allowed"))).rows[0].allowed, false);
});
