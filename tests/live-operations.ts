/** Live Auth/PostgREST smoke. Run only against disposable, loopback fixtures. */
import assert from "node:assert/strict";

function env(key: string) {
  const value = process.env[key];
  assert.ok(value, `Set ${key}`);
  return value;
}

async function smoke() {
  const url = new URL(env("SUPABASE_URL"));
  assert.ok(["127.0.0.1","localhost","[::1]"].includes(url.hostname), "Use a disposable local Supabase");
  const apikey = env("SUPABASE_PUBLISHABLE_KEY");
  const headers = (token: string) => ({ apikey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
  async function logIn(role: string) {
    const result = await fetch(new URL("/auth/v1/token?grant_type=password", url), {
      method: "POST", headers: headers(apikey), body: JSON.stringify({
        email: env(`TEST_SCHOOL_${role}_EMAIL`), password: env(`TEST_SCHOOL_${role}_PASSWORD`),
      }),
    });
    assert.equal(result.status, 200, `${role} email/password sign-in`);
    const { access_token } = await result.json();
    assert.equal(typeof access_token, "string");
    return access_token as string;
  }
  const [admin, teacher, student, parent, other] = await Promise.all(["ADMIN","TEACHER","STUDENT","PARENT","UNRELATED"].map(logIn));
  const classroom = env("TEST_BATCH8_ROOM");
  const learner = env("TEST_BATCH8_STUDENT");
  const unlinked = env("TEST_BATCH8_OTHER_STUDENT");
  const date = new Date(Date.now() + 86_400_000).toISOString().slice(0,10);
  async function rpc(token: string, name: string, body: object, status = 200) {
    const result = await fetch(new URL("/rest/v1/rpc/" + name,url), { method: "POST", headers: headers(token), body: JSON.stringify(body) });
    assert.equal(result.status, status, name);
    return result.status === 204 ? null : await result.json();
  }
  async function select(token: string, relation: string, query: string) {
    const result = await fetch(new URL(`/rest/v1/${relation}?${query}`, url), { headers: headers(token) });
    assert.equal(result.status, 200, relation);
    return await result.json();
  }
  const attendance = { p_classroom: classroom, p_date: date, p_scope_type: "daily", p_subject: "", p_period: 0,
    p_entries: [{ student_id: learner, status: "present", note: "Fictional roll call" }] };
  await rpc(student, "mark_attendance_bulk", attendance, 403);
  await rpc(other, "mark_attendance_bulk", attendance, 403);
  assert.equal(await rpc(teacher, "mark_attendance_bulk", attendance), 1);
  const attendanceQuery = `select=id,status&student_id=eq.${learner}&attendance_date=eq.${date}`;
  for (const role of [teacher, student, parent, admin]) assert.equal((await select(role,"attendance_records",attendanceQuery))[0]?.status,"present");
  assert.deepEqual(await select(other,"attendance_records",attendanceQuery),[]);

  const qr = await rpc(admin,"upsert_student_identity",{ p_student: learner, p_classroom: classroom,p_division:"A",
    p_stream:"General",p_roll:"Fictional-01",p_rotate_token:true });
  assert.equal(typeof qr,"string");
  const verified = await rpc(teacher,"verify_student_qr",{ p_token:qr });
  assert.equal(verified[0]?.student_id,learner);
  assert.ok(!Object.keys(verified[0]).some(key => /phone|contact|email|address/.test(key)));
  await rpc(student,"verify_student_qr",{ p_token:qr },403);
  assert.deepEqual(await rpc(other,"verify_student_qr",{ p_token:qr },403).then(value => value.code), "42501");
  const identityQuery = `select=student_id&student_id=eq.${learner}`;
  assert.deepEqual(await select(other,"student_identities",identityQuery),[]);

  const slot = await rpc(teacher,"publish_ptm_availability",{ p_date:date,p_start:"10:00",p_end:"10:15",p_location:"Fictional room" });
  await rpc(parent,"book_ptm_appointment",{ p_slot:slot,p_student:unlinked,p_topic:"Fictional review" },403);
  const appointment = await rpc(parent,"book_ptm_appointment",{ p_slot:slot,p_student:learner,p_topic:"Fictional review" });
  await rpc(teacher,"save_ptm_note",{p_appointment:appointment,p_notes:"Fictional staff note",p_visibility:"teacher_only"},204);
  assert.deepEqual(await select(parent,"ptm_private_notes",`select=appointment_id&appointment_id=eq.${appointment}`),[]);
  assert.deepEqual(await select(other,"ptm_appointments",`select=id&id=eq.${appointment}`),[]);
  assert.equal((await select(teacher,"ptm_private_notes",`select=appointment_id&appointment_id=eq.${appointment}`)).length,1);
  console.log("Live operations passed: attendance, QR privacy, PTM authorization, staff-only notes, and cross-school denial.");
}

void smoke().catch(error => { console.error(error); process.exitCode = 1; });
