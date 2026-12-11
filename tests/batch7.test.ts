import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import {
  buildAttendanceCsv,
  attendanceInputForSession,
  demoStudentIdentities,
  enumerateDateRange,
  filterVisibleFeedback,
  filterVisiblePtmNotes,
  groupAttendanceByMonth,
  isValidPhone,
  isValidThresholds,
  sanitizeCsvCell,
  summarizeAttendance,
  verifyDemoQrToken,
  type PtmAppointment,
  type StudentFeedbackItem,
} from "../lib/batch7";
import { encodeQrMatrix } from "../lib/qr";
import { collectPages } from "../lib/paged-query";

test("Batch 7 attendance summaries, date ranges, CSV sanitization, QR matrix, and privacy filters", () => {
  const emptyAttendance = summarizeAttendance([]);
  assert.equal(emptyAttendance.total, 0);
  assert.equal(emptyAttendance.percentage, null);
  assert.equal(emptyAttendance.band, "none");

  const summary = summarizeAttendance(
    [
      { status: "present" },
      { status: "present" },
      { status: "late" },
      { status: "excused" },
      { status: "absent" },
    ],
    { minimumPercent: 75, warningPercent: 85 }
  );
  assert.equal(summary.total, 5);
  assert.equal(summary.effectivePresent, 4);
  assert.equal(summary.percentage, 80);
  assert.equal(summary.band, "warning");

  const grouped = groupAttendanceByMonth(
    [
      { id: "1", classroomId: "8-A", studentId: "aarav", date: "2026-12-01", scopeType: "daily", subject: "", periodNumber: 0, status: "present", note: "", markedBy: "meera", updatedAt: "" },
      { id: "2", classroomId: "8-A", studentId: "aarav", date: "2026-11-15", scopeType: "daily", subject: "", periodNumber: 0, status: "absent", note: "", markedBy: "meera", updatedAt: "" },
    ],
    { minimumPercent: 75, warningPercent: 80 }
  );
  assert.equal(grouped[0].month, "2026-12");
  assert.equal(grouped[0].summary.percentage, 100);
  assert.equal(grouped[1].month, "2026-11");
  assert.equal(grouped[1].summary.band, "below");

  assert.deepEqual(enumerateDateRange("2026-12-10", "2026-12-12"), ["2026-12-10", "2026-12-11", "2026-12-12"]);
  assert.deepEqual(enumerateDateRange("2026-12-12", "2026-12-10"), []);

  assert.equal(sanitizeCsvCell("=cmd|' /C calc'!A0"), `"'=cmd|' /C calc'!A0"`);
  assert.equal(sanitizeCsvCell("+SUM(A1:A2)"), `"'+SUM(A1:A2)"`);
  const csv = buildAttendanceCsv([
    { date: "2026-12-10", studentName: "Aarav", classroom: "8-A", scope: "daily", subject: "Daily", period: "-", status: "present", note: "=1+1" },
  ]);
  assert.match(csv, /^"Date","Student"/);
  assert.match(csv, /"'=1\+1"/);

  assert.equal(isValidPhone("+91 98000 00101"), true);
  assert.equal(isValidPhone("invalid-abc"), false);
  assert.equal(isValidThresholds(75, 80), true);
  assert.equal(isValidThresholds(85, 80), false);
  assert.deepEqual(
    attendanceInputForSession(
      [
        { classroomId: "room-a", studentId: "student-a", date: "2026-12-10", scopeType: "daily", subject: "", periodNumber: 0, status: "absent", note: "Reported sick" },
        { classroomId: "room-a", studentId: "student-a", date: "2026-12-10", scopeType: "period", subject: "Mathematics", periodNumber: 1, status: "late", note: "Late bus" },
      ],
      { classroomId: "room-a", studentId: "student-a", date: "2026-12-10", scopeType: "daily", subject: "", periodNumber: 0 }
    ),
    { status: "absent", note: "Reported sick" }
  );
  assert.deepEqual(
    attendanceInputForSession(
      [
        { classroomId: "room-a", studentId: "student-a", date: "2026-12-10", scopeType: "period", subject: "Mathematics", periodNumber: 1, status: "late", note: "Late bus" },
      ],
      { classroomId: "room-a", studentId: "student-a", date: "2026-12-10", scopeType: "period", subject: "Science", periodNumber: 1 }
    ),
    { status: "present", note: "" }
  );

  const qr = encodeQrMatrix("jhl_demo_8a01_9f4c2b");
  assert.equal(qr.length, qr[0].length);
  assert.ok(qr.length >= 21);
  // Top-left 7x7 finder outer corners are dark
  assert.equal(qr[0][0], true);
  assert.equal(qr[0][6], true);
  assert.equal(qr[6][0], true);

  assert.equal(verifyDemoQrToken(demoStudentIdentities, "jhl_demo_8a01_9f4c2b")?.studentId, "aarav");
  assert.equal(verifyDemoQrToken(demoStudentIdentities, "unknown"), null);

  const feedbackItems: StudentFeedbackItem[] = [
    {
      id: "fb-anon",
      studentId: null,
      submitterKey: "aarav",
      category: "safety_safeguarding",
      isAnonymous: true,
      isUrgentSafeguarding: true,
      subjectArea: "",
      message: "Need safer lighting near staircase",
      status: "escalated",
      adminResponse: "",
      createdAt: "2026-12-10T00:00:00Z",
    },
  ];
  assert.equal(filterVisibleFeedback(feedbackItems, "teacher", "meera").length, 0);
  assert.equal(filterVisibleFeedback(feedbackItems, "parent", "parent").length, 0);
  assert.equal(filterVisibleFeedback(feedbackItems, "student", "sana").length, 0);
  assert.equal(filterVisibleFeedback(feedbackItems, "student", "aarav").length, 1);
  assert.equal(filterVisibleFeedback(feedbackItems, "admin", "admin")[0].studentId, null);

  const appt: PtmAppointment = {
    id: "a1",
    teacherId: "meera",
    teacherName: "Meera",
    parentId: "parent",
    studentId: "aarav",
    date: "2026-12-19",
    startTime: "10:00",
    endTime: "10:20",
    topic: "Progress",
    status: "approved",
    privateNote: { authorId: "meera", visibility: "teacher_only", notes: "Confidential note", updatedAt: "" },
  };
  assert.equal(filterVisiblePtmNotes(appt, "parent", "parent"), null);
  assert.equal(filterVisiblePtmNotes(appt, "student", "aarav"), null);
  assert.equal(filterVisiblePtmNotes(appt, "teacher", "meera")?.notes, "Confidential note");
});

test("keyset pagination exports every row and fails closed on a page error", async () => {
  const rows = Array.from({ length: 1203 }, (_, index) => ({ id: String(index).padStart(4, "0") }));
  const result = await collectPages(
    async (after, size) => {
      const eligible = rows.filter(row => !after || row.id > after);
      return { data: eligible.slice(0, size), error: null };
    },
    row => row.id,
    500
  );
  assert.equal(result.error, null);
  assert.deepEqual(result.data, rows);

  const failure = new Error("synthetic page failure");
  const failedResult = await collectPages(
    async after => ({ data: after ? null : rows.slice(0, 500), error: after ? failure : null }),
    row => row.id,
    500
  );
  assert.equal(failedResult.data, null);
  assert.equal(failedResult.error, failure);
});

const uid = (n: number) => `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("Batch 7 PostgreSQL migration enforces RLS, cross-school isolation, privacy, and audit trails", async t => {
  const db = new PGlite();
  t.after(() => db.close());

  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated, anon;
  `);

  for (const file of [
    "202612100001_learning.sql",
    "202612100002_school_backend.sql",
    "202612100003_stream_curriculum.sql",
    "202612100004_school_community.sql",
    "202612100005_batch7_attendance_admin.sql",
    "202612100006_advanced_classroom_secretary.sql",
  ]) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }

  // Users:
  // 1: School A admin, 2: School A teacher, 3: School A student1, 4: School A parent1 (linked to 3 & 5)
  // 5: School A student2 (sibling), 6: School A classmate (unlinked to parent1), 7: School A unlinked parent2
  // 8: School B admin, 9: School B teacher, 10: School B student
  for (let i = 1; i <= 10; i++) {
    await db.query("insert into auth.users values($1)", [uid(i)]);
  }
  await db.query("insert into public.schools values ($1, 'Jai Hind School A'), ($2, 'Other School B')", [uid(100), uid(200)]);
  await db.query(
    `insert into public.school_profiles values
      ($1,$11,'admin','Admin A'), ($2,$11,'teacher','Teacher A'), ($3,$11,'student','Student One'),
      ($4,$11,'parent','Parent One'), ($5,$11,'student','Student Two'), ($6,$11,'student','Classmate'),
      ($7,$11,'parent','Unlinked Parent'), ($8,$12,'admin','Admin B'), ($9,$12,'teacher','Teacher B'),
      ($10,$12,'student','Student B')`,
    [uid(1), uid(2), uid(3), uid(4), uid(5), uid(6), uid(7), uid(8), uid(9), uid(10), uid(100), uid(200)]
  );
  await db.query("insert into public.classrooms values ($1,$3,8,'A'), ($2,$4,8,'B')", [uid(300), uid(400), uid(100), uid(200)]);
  await db.query(
    `insert into public.classroom_members values
      ($1,$3,$5,'teacher'), ($1,$3,$6,'student'), ($1,$3,$7,'student'), ($1,$3,$8,'student'),
      ($2,$4,$9,'teacher'), ($2,$4,$10,'student')`,
    [uid(100), uid(200), uid(300), uid(400), uid(2), uid(3), uid(5), uid(6), uid(9), uid(10)]
  );
  await db.query(
    "insert into public.parent_students(school_id, parent_id, student_id) values ($1,$2,$3), ($1,$2,$4)",
    [uid(100), uid(4), uid(3), uid(5)]
  );

  const as = <T>(person: number | null, fn: (tx: Transaction) => Promise<T>) =>
    db.transaction(async tx => {
      await tx.exec(person ? "set local role authenticated" : "set local role anon");
      if (person) await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid(person)]);
      return fn(tx);
    });
  const denied = (p: Promise<unknown>) => assert.rejects(p, { code: "42501" });

  await t.test("attendance marking, correction audit, notifications, and thresholds are isolated", async () => {
    await denied(as(null, tx => tx.query("select * from public.attendance_records")));
    await denied(
      as(9, tx =>
        tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'daily', '', 0::smallint, $2::jsonb)", [
          uid(300),
          JSON.stringify([{ student_id: uid(3), status: "present" }]),
        ])
      )
    );
    await denied(
      as(3, tx =>
        tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'daily', '', 0::smallint, $2::jsonb)", [
          uid(300),
          JSON.stringify([{ student_id: uid(3), status: "present" }]),
        ])
      )
    );

    // Teacher marks daily attendance with student1 absent
    await as(2, tx =>
      tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'daily', '', 0::smallint, $2::jsonb)", [
        uid(300),
        JSON.stringify([
          { student_id: uid(3), status: "absent", note: "Unwell" },
          { student_id: uid(5), status: "present" },
        ]),
      ])
    );
    // Period attendance
    await as(2, tx =>
      tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'period', 'Mathematics', 1::smallint, $2::jsonb)", [
        uid(300),
        JSON.stringify([{ student_id: uid(3), status: "late", note: "Arrived 9:10" }]),
      ])
    );

    // Correction without reason fails
    await assert.rejects(
      as(2, tx =>
        tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'daily', '', 0::smallint, $2::jsonb, null)", [
          uid(300),
          JSON.stringify([{ student_id: uid(3), status: "present", note: "" }]),
        ])
      ),
      { code: "22023" }
    );
    // Correction with reason succeeds and creates audit row
    await as(2, tx =>
      tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'daily', '', 0::smallint, $2::jsonb, 'Parent called with late slip')", [
        uid(300),
        JSON.stringify([{ student_id: uid(3), status: "late", note: "Late slip" }]),
      ])
    );
    assert.equal((await as(3, tx => tx.query("select * from public.attendance_audit_history"))).rows.length, 1);
    await as(2, tx =>
      tx.query("select public.mark_attendance_bulk($1, '2026-12-10', 'daily', '', 0::smallint, $2::jsonb)", [
        uid(300),
        JSON.stringify([{ student_id: uid(3), status: "late", note: "Late slip" }]),
      ])
    );
    const unchangedAttendance = await as(3, tx =>
      tx.query<{ status: string; note: string }>(
        "select status, note from public.attendance_records where student_id = $1 and attendance_date = '2026-12-10' and scope_type = 'daily'",
        [uid(3)]
      )
    );
    assert.deepEqual(unchangedAttendance.rows, [{ status: "late", note: "Late slip" }]);
    assert.equal((await as(3, tx => tx.query("select * from public.attendance_audit_history"))).rows.length, 1);

    // Notifications visible to student 3 and parent 4, invisible to unlinked parent 7 and school B
    const notifs = await as(4, tx => tx.query<{ id: string }>("select id from public.attendance_notifications"));
    assert.equal(notifs.rows.length, 1);
    assert.equal((await as(3, tx => tx.query("select * from public.attendance_records"))).rows.length, 2);
    assert.equal((await as(4, tx => tx.query("select * from public.attendance_records"))).rows.length, 3);
    assert.equal((await as(7, tx => tx.query("select * from public.attendance_records"))).rows.length, 0);
    assert.equal((await as(9, tx => tx.query("select * from public.attendance_records"))).rows.length, 0);
    assert.equal((await as(7, tx => tx.query("select * from public.attendance_notifications"))).rows.length, 0);
    assert.equal((await as(10, tx => tx.query("select * from public.attendance_notifications"))).rows.length, 0);
    await denied(as(7, tx => tx.query("select public.mark_attendance_notification_read($1)", [notifs.rows[0].id])));
    await as(4, tx => tx.query("select public.mark_attendance_notification_read($1)", [notifs.rows[0].id]));

    // Thresholds admin-only
    await denied(as(2, tx => tx.query("select public.update_school_attendance_settings(70::smallint, 80::smallint)")));
    await as(1, tx => tx.query("select public.update_school_attendance_settings(78::smallint, 85::smallint)"));
  });

  await t.test("leave approval integrates excused attendance records and preserves tenant boundaries", async () => {
    await denied(as(7, tx => tx.query("select public.submit_leave_request($1, $2, '2026-12-14', '2026-12-15', 'Trip')", [uid(300), uid(3)])));
    const leave = (
      await as(4, tx =>
        tx.query<{ id: string }>("select public.submit_leave_request($1, $2, '2026-12-14', '2026-12-15', 'Medical rest') as id", [uid(300), uid(3)])
      )
    ).rows[0].id;
    await denied(as(3, tx => tx.query("select public.review_leave_request($1, 'approved', 'Self')", [leave])));
    await denied(as(9, tx => tx.query("select public.review_leave_request($1, 'approved', 'Cross school')", [leave])));
    await as(2, tx => tx.query("select public.review_leave_request($1, 'approved', 'Approved by class teacher')", [leave]));

    const excused = await as(3, tx =>
      tx.query("select attendance_date::text, status from public.attendance_records where student_id = $1 and status = 'excused' order by attendance_date", [uid(3)])
    );
    assert.equal(excused.rows.length, 2);
  });

  await t.test("digital student ID uses opaque QR verification restricted to same-school staff", async () => {
    await denied(as(2, tx => tx.query("select public.upsert_student_identity($1, $2, 'A', 'General', '08A-01')", [uid(3), uid(300)])));
    const token = (
      await as(1, tx =>
        tx.query<{ token: string }>("select public.upsert_student_identity($1, $2, 'A', 'General', '08A-01') as token", [uid(3), uid(300)])
      )
    ).rows[0].token;
    assert.ok(token.startsWith("jhl_"));

    await denied(as(3, tx => tx.query("select * from public.verify_student_qr($1)", [token])));
    await denied(as(4, tx => tx.query("select * from public.verify_student_qr($1)", [token])));
    // School B teacher cannot verify School A student token
    assert.equal((await as(9, tx => tx.query("select * from public.verify_student_qr($1)", [token]))).rows.length, 0);

    const verified = await as(2, tx => tx.query<{ display_name: string; roll_number: string }>("select display_name, roll_number from public.verify_student_qr($1)", [token]));
    assert.deepEqual(verified.rows, [{ display_name: "Student One", roll_number: "08A-01" }]);
  });

  await t.test("family emergency contacts and PTM private notes enforce strict authorization", async () => {
    await denied(as(7, tx => tx.query("select public.upsert_emergency_contact($1, 'Intruder', 'Other', '+91 90000 00001')", [uid(3)])));
    const contactId = (
      await as(4, tx =>
        tx.query<{ id: string }>("select public.upsert_emergency_contact($1, 'Parent One', 'Mother', '+91 98000 00101', true) as id", [uid(3)])
      )
    ).rows[0].id;
    assert.ok(contactId);
    // Teachers, classmates, unlinked parents, and other schools cannot read emergency contacts
    assert.equal((await as(2, tx => tx.query("select * from public.student_emergency_contacts"))).rows.length, 0);
    assert.equal((await as(6, tx => tx.query("select * from public.student_emergency_contacts"))).rows.length, 0);
    assert.equal((await as(7, tx => tx.query("select * from public.student_emergency_contacts"))).rows.length, 0);
    assert.equal((await as(8, tx => tx.query("select * from public.student_emergency_contacts"))).rows.length, 0);
    assert.equal((await as(4, tx => tx.query("select * from public.student_emergency_contacts"))).rows.length, 1);

    const slot = (
      await as(2, tx =>
        tx.query<{ id: string }>("select public.publish_ptm_availability('2026-12-19', '10:00', '10:20', 'Room 204') as id")
      )
    ).rows[0].id;
    await denied(as(7, tx => tx.query("select public.book_ptm_appointment($1, $2, 'Progress')", [slot, uid(3)])));
    const appt = (
      await as(4, tx =>
        tx.query<{ id: string }>("select public.book_ptm_appointment($1, $2, 'Mathematics progress') as id", [slot, uid(5)])
      )
    ).rows[0].id;
    await assert.rejects(as(4, tx => tx.query("select public.book_ptm_appointment($1, $2, 'Double book')", [slot, uid(3)])), { code: "22023" });
    await as(2, tx => tx.query("select public.update_ptm_appointment($1, 'approved')", [appt]));
    await denied(as(4, tx => tx.query("select public.save_ptm_note($1, 'Parent note', 'teacher_only')", [appt])));
    await as(2, tx => tx.query("select public.save_ptm_note($1, 'Teacher confidential observation', 'teacher_only')", [appt]));
    assert.equal((await as(4, tx => tx.query("select * from public.ptm_private_notes"))).rows.length, 0);
    assert.equal((await as(5, tx => tx.query("select * from public.ptm_private_notes"))).rows.length, 0);
    assert.equal((await as(10, tx => tx.query("select * from public.ptm_private_notes"))).rows.length, 0);
    await denied(as(4, tx => tx.query("select public.save_ptm_note($1, 'Parent overwrite attempt', 'participants')", [appt])));
    await denied(as(4, tx => tx.query("select public.save_ptm_note($1, 'Parent visibility change attempt', 'teacher_only')", [appt])));
    await denied(as(10, tx => tx.query("select public.save_ptm_note($1, 'Cross-school overwrite attempt', 'participants')", [appt])));
    await denied(as(4, tx => tx.query("delete from public.ptm_private_notes where appointment_id = $1", [appt])));
    const preservedNote = await as(2, tx =>
      tx.query<{ visibility: string; notes: string }>(
        "select visibility, notes from public.ptm_private_notes where appointment_id = $1",
        [appt]
      )
    );
    assert.deepEqual(preservedNote.rows, [{ visibility: "teacher_only", notes: "Teacher confidential observation" }]);
    assert.equal((await as(2, tx => tx.query("select * from public.ptm_private_notes"))).rows.length, 1);

    const laterSlot = (
      await as(2, tx =>
        tx.query<{ id: string }>("select public.publish_ptm_availability('2026-12-19', '10:30', '10:50', 'Room 204') as id")
      )
    ).rows[0].id;
    const laterAppt = (
      await as(4, tx =>
        tx.query<{ id: string }>("select public.book_ptm_appointment($1, $2, 'Sibling progress') as id", [laterSlot, uid(3)])
      )
    ).rows[0].id;
    await assert.rejects(
      as(4, tx => tx.query("select public.update_ptm_appointment($1, 'rescheduled', '2026-12-19', '10:40', '11:00')", [appt])),
      { code: "22023" }
    );
    await denied(as(9, tx => tx.query("select public.update_ptm_appointment($1, 'rescheduled', '2026-12-19', '11:00', '11:20')", [appt])));
    await as(4, tx => tx.query("select public.update_ptm_appointment($1, 'rescheduled', '2026-12-19', '11:00', '11:20')", [appt]));
    assert.equal(
      (await as(4, tx =>
        tx.query<{ slot_date: string; start_time: string }>(
          "select slot_date::text, start_time::text from public.ptm_appointments where id = $1",
          [appt]
        )
      )).rows[0].start_time,
      "11:00:00"
    );
    assert.ok(laterAppt);

    const overlapSlotA = (
      await as(2, tx =>
        tx.query<{ id: string }>("select public.publish_ptm_availability('2026-12-20', '10:00', '10:30', 'Room 204') as id")
      )
    ).rows[0].id;
    const overlapSlotB = (
      await as(2, tx =>
        tx.query<{ id: string }>("select public.publish_ptm_availability('2026-12-20', '10:15', '10:45', 'Room 204') as id")
      )
    ).rows[0].id;
    const concurrentBookings = await Promise.allSettled([
      as(4, tx => tx.query("select public.book_ptm_appointment($1, $2, 'Meeting A')", [overlapSlotA, uid(3)])),
      as(4, tx => tx.query("select public.book_ptm_appointment($1, $2, 'Meeting B')", [overlapSlotB, uid(5)])),
    ]);
    assert.equal(concurrentBookings.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(concurrentBookings.filter(result => result.status === "rejected").length, 1);
  });

  await t.test("anonymous safeguarding feedback protects student identity and audit logs stay admin-only", async () => {
    const fbId = (
      await as(3, tx =>
        tx.query<{ id: string }>(
          "select public.submit_student_feedback('safety_safeguarding', 'Staircase railing needs urgent repair.', true, true, 'Campus') as id"
        )
      )
    ).rows[0].id;
    assert.ok(fbId);

    // Anonymous submission hides student_id even from school admin, while student still sees own status
    const adminView = await as(1, tx => tx.query<{ student_id: string | null; status: string }>("select student_id, status from public.student_feedback"));
    assert.deepEqual(adminView.rows, [{ student_id: null, status: "escalated" }]);
    assert.equal((await as(3, tx => tx.query("select * from public.student_feedback"))).rows.length, 1);
    assert.equal((await as(2, tx => tx.query("select * from public.student_feedback"))).rows.length, 0);
    assert.equal((await as(6, tx => tx.query("select * from public.student_feedback"))).rows.length, 0);
    assert.equal((await as(8, tx => tx.query("select * from public.student_feedback"))).rows.length, 0);

    await denied(as(2, tx => tx.query("select public.review_student_feedback($1, 'resolved', 'Fixed')", [fbId])));
    await as(1, tx => tx.query("select public.review_student_feedback($1, 'resolved', 'Railing repaired.')", [fbId]));

    // Classroom details & audit logs
    await denied(as(2, tx => tx.query("select public.upsert_classroom_details($1, 'A', '2026–27', 42::smallint, $2)", [uid(300), uid(2)])));
    await as(1, tx => tx.query("select public.upsert_classroom_details($1, 'A', '2026–27', 42::smallint, $2)", [uid(300), uid(2)]));
    assert.ok((await as(1, tx => tx.query("select * from public.admin_audit_logs"))).rows.length >= 4);
    assert.equal((await as(2, tx => tx.query("select * from public.admin_audit_logs"))).rows.length, 0);
    assert.equal((await as(8, tx => tx.query("select * from public.admin_audit_logs where school_id = $1", [uid(100)]))).rows.length, 0);
    assert.equal((await as(10, tx => tx.query("select * from public.admin_audit_logs"))).rows.length, 0);
  });
});
