import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { checkCommunityText, isCommunityPdf, proposeClassroomEvents, type CommunityFeed, type CommunityGroup } from "../lib/community";
import { parseCommunityMutation } from "../lib/community-http";

const id = (value: number) => `55000000-0000-4000-8000-${String(value).padStart(12,"0")}`;

test("contact guard, PDF gate and secretary drafts run without a provider", async () => {
  for (const value of ["Email sample@example.test", "Call 90000 12345", "मेरा पता", "Open https://example.test", "You are worthless"]) {
    assert.ok(checkCommunityText(value));
  }
  assert.equal(checkCommunityText("Biology practical on 2030-01-16"), undefined);
  assert.deepEqual(proposeClassroomEvents("Chemistry practical on 2030-01-16\nHomework next Friday\nReminder: contact me"),
    [{ title:"Chemistry practical", date:"2030-01-16", kind:"practical" }, { title:"Homework next Friday", date:"", kind:"homework" }]);
  assert.equal(isCommunityPdf(Buffer.from("%PDF-1.7\n%%EOF")), true);
  assert.equal(isCommunityPdf(Buffer.from("<script>unsafe</script>")), false);
  const read = (payload: object, action = "post") => parseCommunityMutation(new Request("https://school.example.test/api/community",
    { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ action,payload }) }));
  assert.equal(await read({ channel:id(1),body:"Email sample@example.test" }), undefined);
  assert.equal(await read({ channel:id(1),data:Buffer.from("not pdf").toString("base64") },"resource"), undefined);
  assert.ok(await read({ channel:id(1),body:"Could we review sampling?" }));
});

test("community database enforces verified rosters, anonymous projection, moderation and private PDF access", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated,anon;`);
  for (const migration of ["202612100001_learning","202612100002_school_backend","202612100003_stream_curriculum","202612100004_school_community","202612100005_batch7_attendance_admin","202612100006_advanced_classroom_secretary"]) {
    await db.exec(await readFile(`supabase/migrations/${migration}.sql`,"utf8"));
  }
  await db.exec(await readFile("supabase/migrations/202612100007_messenger.sql","utf8"));
  for (let i=1; i<=8; i++) await db.query("insert into auth.users values($1,$2)",[id(i),`fixture${i}@example.test`]);
  await db.query("insert into public.schools values($1,'Fixture school'),($2,'Other school')",[id(10),id(11)]);
  await db.query(`insert into public.school_profiles values
    ($1,$9,'admin','Administrator'),($2,$9,'teacher','Teacher'),($3,$9,'student','Learner A'),($4,$9,'student','Learner B'),
    ($5,$9,'student','Commerce learner'),($6,$9,'parent','Linked parent'),($7,$10,'student','Other school learner'),($8,$9,'teacher','Unassigned teacher')`,
    Array.from({length:8},(_,i)=>id(i+1)).concat(id(10),id(11)));
  await db.query(`insert into public.classrooms(id,school_id,grade,name,division) values
    ($1,$4,12,'Class A','A'),($2,$4,12,'Class B','B'),($3,$4,12,'Class C','C')`,[id(20),id(21),id(22),id(10)]);
  await db.query(`insert into public.classroom_members values
    ($1,$2,$5,'teacher'),($1,$2,$6,'student'),($1,$3,$7,'student'),($1,$4,$8,'student')`,
    [id(10),id(20),id(21),id(22),id(2),id(3),id(4),id(5)]);
  await db.query("insert into public.parent_students(school_id,parent_id,student_id) values($1,$2,$3)",[id(10),id(6),id(3)]);
  await db.query(`insert into public.academic_combinations(id,school_id,academic_year,grade,stream,label,subjects) values
    ($1,$4,'2026–27',12,'Science','PCB',array['Physics','Biology']),($2,$4,'2026–27',12,'Science','PCM',array['Physics','Mathematics']),
    ($3,$4,'2026–27',12,'Commerce','Commerce',array['Economics','English'])`,[id(30),id(31),id(32),id(10)]);
  await db.query("insert into public.academic_enrollments(student_id,school_id,combination_id) values($1,$4,$5),($2,$4,$6),($3,$4,$7)",
    [id(3),id(4),id(5),id(10),id(30),id(31),id(32)]);
  await db.query("insert into public.academic_teaching(teacher_id,school_id,combination_id,subject) values($1,$2,$3,'Biology')",[id(2),id(10),id(30)]);
  const as = <T>(person: number | null, fn: (tx: Transaction)=>Promise<T>) => db.transaction(async tx => {
    await tx.exec(person===null ? "set local role anon" : "set local role authenticated");
    if (person!==null) await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[id(person)]);
    return fn(tx);
  });
  const mutate = (person:number,action:string,payload:object) =>
    as(person,tx=>tx.query<{result:{id:string}}>("select public.community_mutate($1,$2::jsonb) as result",[action,JSON.stringify(payload)])).then(result=>result.rows[0].result);
  const groups = (person:number) => as(person,tx=>tx.query<{result:CommunityGroup[]}>("select public.community_groups() as result")).then(result=>result.rows[0].result);
  const feed = (person:number,channel:string,query="") => as(person,tx=>tx.query<{result:CommunityFeed}>("select public.community_feed($1,$2) as result",[channel,query])).then(result=>result.rows[0].result);
  const denied = (promise:Promise<unknown>) => assert.rejects(promise,{code:"42501"});

  await denied(as(null,tx=>tx.query("select public.community_groups()")));
  await denied(as(3,tx=>tx.query("select email from auth.users")));
  await denied(as(3,tx=>tx.query("select * from school_private.community_posts")));
  await denied(mutate(3,"create",{kind:"school",name:"Unauthorized"}));
  const divisionA=(await mutate(1,"create",{kind:"division",classroom:id(20),name:"Division A"})).id;
  const divisionB=(await mutate(1,"create",{kind:"division",classroom:id(21),name:"Division B"})).id;
  const shared=(await mutate(1,"create",{kind:"stream",grade:12,stream:"Science",year:"2026–27",name:"Science Class 12"})).id;
  const biology=(await mutate(1,"create",{kind:"subject",grade:12,stream:"Science",subject:"Biology",year:"2026–27",name:"Biology"})).id;
  const school=(await mutate(1,"create",{kind:"school",name:"School announcements"})).id;
  await t.test("messenger enforces room, attachment, signal and family access",async()=>{
    const call=(person:number,op:string,args:object={})=>as(person,tx=>tx.query<{v:unknown}>(
      "select public.messenger($1,$2::jsonb) v",[op,JSON.stringify(args)])).then(q=>q.rows[0].v);
    const room=divisionA;
    const send={room,body:"Study guide",nonce:id(90),format:"pdf",data:Buffer.from("%PDF-1.7\n%%EOF").toString("base64")};
    await denied(call(3,"send",send));
    await assert.rejects(call(2,"send",{...send,data:"TVo="}),{code:"22023"});
    const root=await call(2,"send",send) as {id:string};
    assert.deepEqual(await call(2,"send",send),root);
    const target={room,id:root.id};
    const signals=(person:number)=>as(person,tx=>tx.query("select room from public.messenger_signals"));
    assert.equal((await signals(3)).rows.length,1);
    for(const person of [4,6,7,8]){
      await denied(call(person,"history",{room}));
      await denied(call(person,"download",target));
      assert.equal((await signals(person)).rows.length,0);
    }
    assert.deepEqual(await call(3,"download",target),{format:"pdf",data:send.data});
    const unread=async()=> (await call(3,"rooms") as {id:string,unread:number}[]).find(x=>x.id===room)?.unread;
    assert.equal(await unread(),1);
    await call(3,"seen",target);
    assert.equal(await unread(),0);
    await call(3,"react",{...target,reaction:"thanks"});
    await call(3,"send",{room,nonce:id(91),body:"Thank you",reply:root.id});
    await denied(call(3,"edit",{...target,body:"Changed"}));
    await call(2,"edit",{...target,body:"Updated"});
    await call(3,"report",target);
    await call(2,"pin",{...target,value:true});
    const history=await call(2,"history",{room}) as {reply:string,reactions:object,reported:boolean}[];
    assert.equal(history[0].reply,root.id);
    assert.deepEqual(history[1].reactions,{thanks:1});
    assert.equal(history[1].reported,true);
    await call(1,"remove",target);
    await denied(call(3,"download",target));
    const family={parent:id(6),student:id(3),staff:id(2)};
    await denied(call(6,"family",family));
    await denied(call(1,"family",{...family,staff:id(8)}));
    const pair=await call(1,"family",family) as {room:string};
    const sent=await call(6,"send",{...pair,nonce:id(92),body:"When is the meeting?"}) as {id:string};
    const flagged={...pair,id:sent.id};
    await denied(call(1,"remove",flagged));
    await call(6,"report",flagged);
    await denied(call(2,"reports"));
    assert.match(JSON.stringify(await call(1,"reports")),/When is the meeting/);
    await call(1,"resolve",flagged);
    await denied(call(1,"remove",flagged));
    await call(2,"history",pair);
    await denied(call(3,"history",pair));
    await denied(call(1,"history",pair));
    const staff=await call(1,"staff") as object;
    await call(8,"history",staff);
    await denied(call(6,"history",staff));
    await denied(call(7,"history",staff));
    await denied(call(3,"send",{room:divisionB,body:"Wrong division",nonce:id(93)}));
    await denied(call(7,"send",{room:school,body:"Wrong school",nonce:id(94)}));
    await denied(call(3,"download",target));
    await denied(call(3,"send",{room:school,body:"Restricted",nonce:id(95)}));
    await denied(call(1,"family",{...family,student:id(4)}));
    await denied(call(1,"family",{...family,staff:id(4)}));
    await call(3,"preferences",{room,notify:false,push:false});
    await call(2,"send",{room,body:"New reminder",nonce:id(96)});
    const muted=(await call(3,"rooms") as {id:string; unread:number; notification:string|null}[]).find(x=>x.id===room);
    assert.equal(muted?.unread,1);
    assert.equal(muted?.notification,null);
  });
  assert.deepEqual(new Set((await groups(3)).map(item=>item.id)),new Set([divisionA,shared,biology,school]));
  assert.deepEqual(new Set((await groups(4)).map(item=>item.id)),new Set([divisionB,shared,school]));
  await denied(feed(5,shared)); await denied(feed(7,shared)); await denied(feed(6,shared));
  await denied(feed(8,shared)); await denied(feed(4,divisionA)); await denied(feed(3,divisionB));
  await denied(mutate(3,"post",{channel:school,kind:"question",body:"Can I ask anything?"}));
  await assert.rejects(mutate(3,"post",{channel:shared,kind:"question",body:"Email student@example.test"}),{code:"22023"});
  await assert.rejects(mutate(4,"post",{channel:shared,kind:"question",body:"Call 90000 12345"}),{code:"22023"});
  const question=(await mutate(4,"post",{channel:shared,kind:"question",anonymous:true,body:"How do quadrats reduce bias?"})).id;
  const learnerView=(await feed(3,shared,"quadrats")).posts[0];
  assert.equal(learnerView.author,"Anonymous learner");
  assert.equal("author_id" in learnerView,false);
  assert.equal(JSON.stringify(learnerView).includes(id(4)),false);
  assert.equal((await feed(2,shared)).posts[0].author,"Learner B");
  await denied(mutate(3,"pin",{channel:shared,post:question,value:true}));
  await mutate(2,"pin",{channel:shared,post:question,value:true});
  await mutate(3,"post",{channel:shared,post:question,kind:"reply",body:"A random sample reduces selection bias."});
  await mutate(3,"report",{channel:shared,post:question,reason:"other"});
  assert.equal((await feed(3,shared)).reports.length,0);
  const queue=(await feed(2,shared)).reports;
  assert.equal(queue[0].postId,question);
  await mutate(2,"hide",{channel:shared,post:question,value:true});
  assert.equal((await feed(3,shared)).posts.length,0);
  await mutate(2,"resolve",{channel:shared,report:queue[0].id});
  assert.equal((await feed(2,shared)).reports.length,0);
  await mutate(2,"restrict",{channel:shared,value:true});
  await denied(mutate(3,"post",{channel:shared,kind:"question",body:"A new question"}));
  const announcement=(await mutate(2,"post",{channel:shared,kind:"announcement",body:"The revised exam is on 2030-01-16.",
    date:"2030-01-16",title:"Science practical",eventKind:"practical"})).id;
  await mutate(3,"ack",{channel:shared,post:announcement});
  assert.equal((await feed(2,shared,"revised")).posts[0].acknowledgements,1);
  assert.equal((await groups(3)).find(item=>item.id===shared)?.unread,1);
  await mutate(3,"seen",{channel:shared,post:announcement});
  assert.equal((await groups(3)).find(item=>item.id===shared)?.unread,0);
  const pdf=Buffer.from("%PDF-1.7\n%%EOF").toString("base64");
  await denied(mutate(4,"resource",{channel:shared,title:"Unauthorized",chapter:"Plants",category:"worksheet",data:pdf}));
  await assert.rejects(mutate(2,"resource",{channel:shared,title:"Invalid",chapter:"Plants",category:"notes",data:"bm90IHBkZg=="}),{code:"22023"});
  const file=(await mutate(2,"resource",{channel:shared,title:"Lab worksheet",chapter:"Plants",category:"worksheet",data:pdf})).id;
  const download=(person:number)=>as(person,tx=>tx.query<{result:string}>("select public.community_download($1) as result",[file]));
  assert.equal((await download(4)).rows[0].result,pdf);
  for (const person of [5,6,7,8]) await denied(download(person));
  await denied(as(2,tx=>tx.query("select public.community_audit_log()")));
  const calendar=await as(6,tx=>tx.query<{items:unknown[]}>("select public.community_calendar() as items"));
  assert.equal(calendar.rows[0].items.length,1);
  assert.match(JSON.stringify(calendar.rows[0]),/Science practical/);
  assert.doesNotMatch(JSON.stringify(calendar.rows[0]),/Learner A|submission|author/);
  for (let i=0;i<20;i++) await mutate(8,"ack",{channel:school,post:(i===0 ?
    (await mutate(1,"post",{channel:school,kind:"announcement",body:"School rehearsal begins tomorrow."})).id :
    (await feed(8,school)).posts[0].id)});
  await assert.rejects(mutate(8,"post",{channel:school,kind:"announcement",body:"Extra notice"}),{code:"P0429"});
});
