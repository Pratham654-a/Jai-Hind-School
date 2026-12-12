-- Batch 9.2. Community channels remain authoritative for academic rooms.
create table school_private.messenger_rooms (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools,
 parent_id uuid references public.school_profiles,
 student_id uuid references public.school_profiles,
 staff_id uuid references public.school_profiles,
 check ((parent_id is null and student_id is null and staff_id is null)
     or (parent_id is not null and student_id is not null and staff_id is not null)),
 unique nulls not distinct(school_id,parent_id,student_id,staff_id)
);

create view school_private.messenger_access as
select c.id,c.school_id,c.name,c.kind,school_private.community_moderator(c) as moderator,
 school_private.community_moderator(c) or (not c.staff_only and school_private.my_role()='student'
 and exists(select from public.school_profiles t where t.school_id=c.school_id and t.role='teacher'
 and school_private.community_scope(t.id,c,'teacher'))) as writable
from school_private.community_channels c where school_private.community_read(c)
union all
select r.id,r.school_id,case when r.parent_id is null then 'School staff'
 else concat(s.display_name,' / ',p.display_name,' / ',t.display_name) end,
 case when r.parent_id is null then 'staff' else 'family' end,
 school_private.is_school_admin(r.school_id),true
from school_private.messenger_rooms r
left join public.school_profiles s on s.id=r.student_id and s.school_id=r.school_id and s.role='student'
left join public.school_profiles p on p.id=r.parent_id and p.school_id=r.school_id and p.role='parent'
left join public.school_profiles t on t.id=r.staff_id and t.school_id=r.school_id
where r.school_id=school_private.my_school() and
 ((r.parent_id is null and school_private.my_role() in ('admin','teacher')) or
 (auth.uid() in (p.id,t.id) and exists(select from public.parent_students l where l.school_id=r.school_id
 and l.student_id=s.id and l.parent_id=p.id) and
 (t.role='admin' or (t.role='teacher' and exists(select from public.classroom_members a
 join public.classroom_members b using(classroom_id,school_id) where a.school_id=r.school_id
 and a.profile_id=s.id and a.role='student' and b.profile_id=t.id and b.role='teacher')))));

create table school_private.messages (
 id bigint generated always as identity primary key, room uuid not null,
 author uuid references public.school_profiles on delete set null, nonce uuid not null,
 body text not null check(length(body) between 1 and 2000),
 reply bigint, sent timestamptz not null default clock_timestamp(), edited timestamptz,
 pinned boolean not null default false, removed boolean not null default false,
 format text, attachment bytea,
 unique(room,author,nonce), unique(room,id), foreign key(room,reply) references school_private.messages(room,id)
);
create table school_private.message_state (
 member uuid references public.school_profiles on delete cascade, room uuid, seen bigint not null default 0,
 notify boolean not null default true, push boolean not null default false, primary key(member,room)
);
create table school_private.message_reactions (
 message bigint references school_private.messages, member uuid references public.school_profiles on delete cascade,
 reaction text not null check(reaction in ('thanks','agree','question')), primary key(message,member)
);
create table school_private.message_log (
 school_id uuid not null, room uuid not null, message bigint, actor uuid, operation text not null,
 previous_body text, happened timestamptz default clock_timestamp()
);
create index message_log_actor on school_private.message_log(actor,happened);
create index message_log_item on school_private.message_log(message,operation);
create view school_private.open_message_reports as
 select l.school_id,l.room,l.message,max(l.happened) as reported
 from school_private.message_log l where l.operation='report'
 and not exists(select from school_private.message_log z where z.message=l.message
   and z.operation in ('resolve','remove') and z.happened>=l.happened)
 group by l.school_id,l.room,l.message;
revoke all on school_private.open_message_reports from public,anon,authenticated;
revoke all on school_private.messages,school_private.message_state,school_private.message_reactions,
 school_private.message_log,school_private.messenger_rooms,school_private.messenger_access from public,anon,authenticated;

-- Only opaque invalidations enter Postgres Changes. Never delete signal rows.
create table public.messenger_signals(room uuid primary key, revision uuid not null);
alter table public.messenger_signals enable row level security;
revoke all on public.messenger_signals from public,anon,authenticated;
grant select on public.messenger_signals to authenticated;
create function school_private.messenger_allowed(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from school_private.messenger_access where id=target)
$$;
revoke all on function school_private.messenger_allowed(uuid) from public,anon;
grant execute on function school_private.messenger_allowed(uuid) to authenticated;
create policy messenger_members on public.messenger_signals for select to authenticated
 using(school_private.messenger_allowed(room));
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables)
 then alter publication supabase_realtime add table public.messenger_signals; end if;
end $$;

create function school_private.message_file(fmt text, encoded text) returns bytea
language plpgsql set search_path='' as $$
declare b bytea; txt text;
begin
 b:=decode(encoded,'base64');
 if length(b) between 1 and 1048576 then
  if fmt='png' and substring(b,1,16)=decode('89504e470d0a1a0a0000000d49484452','hex')
   and substring(b,length(b)-11)=decode('0000000049454e44ae426082','hex') then return b;
  elsif fmt='jpg' and substring(b,1,3)=decode('ffd8ff','hex') and substring(b,length(b)-1)=decode('ffd9','hex') then return b;
  elsif fmt='pdf' and substring(b,1,5)=convert_to('%PDF-','UTF8') then
   txt:=encode(b,'escape');
   if txt ~ '%%EOF[[:space:]]*$' and txt !~* '/(JS|JavaScript|Launch|EmbeddedFile|OpenAction|AA|RichMedia|XFA)|<script|#[0-9a-f]{2}' then return b; end if;
  elsif fmt='txt' then
   txt:=convert_from(b,'UTF8');
   if school_private.community_text_allowed(txt) and txt !~* '(<|^#!|^MZ|@echo|powershell)' then return b; end if;
  end if;
 end if;
 raise exception 'Unsupported attachment' using errcode='22023';
end $$;
revoke all on function school_private.message_file(text,text) from public,anon,authenticated;

create function public.messenger(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); sid uuid:=school_private.my_school(); rid uuid;
 r school_private.messenger_access%rowtype; m school_private.messages%rowtype;
 mid bigint; content text; file_bytes bytea; result jsonb; old_body text;
begin
 if sid is null then raise exception 'Denied' using errcode='42501'; end if;
 if jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>1450000 or op is null
 then raise exception 'Invalid request' using errcode='22023'; end if;
 if op='reports' then
  if school_private.is_school_admin(sid) is not true then raise exception 'Denied' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(item order by reported),'[]') from (
   select l.reported,jsonb_build_object('id',x.id::text,'room',x.room,'body',x.body,'reported',l.reported) item
   from school_private.open_message_reports l join school_private.messages x on x.id=l.message
   where l.school_id=sid and not x.removed order by l.reported limit 100) queue);
 end if;
 if op='rooms' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'kind',a.kind,
   'moderator',a.moderator,'writable',a.writable,'notify',coalesce(st.notify,true),'push',coalesce(st.push,false),
   'unread',u.n,'notification',case when u.n>0 and coalesce(st.notify,true) then 'New school message' end)
   order by a.name,a.id),'[]') from school_private.messenger_access a
   left join school_private.message_state st on st.member=me and st.room=a.id
   cross join lateral (select count(*) n from school_private.messages x where x.room=a.id and not x.removed
    and x.author is distinct from me and x.id>coalesce(st.seen,0)) u);
 end if;
 if op in ('staff','family') then
  if not school_private.is_school_admin(sid) or (op='family' and
    (args->>'parent' is null or args->>'student' is null or args->>'staff' is null))
    then raise exception 'Denied' using errcode='42501'; end if;
  if op='family' and not exists(
   select from public.parent_students l join public.school_profiles t on t.school_id=l.school_id
   where l.school_id=sid and l.parent_id=(args->>'parent')::uuid and l.student_id=(args->>'student')::uuid
    and t.id=(args->>'staff')::uuid and (t.role='admin' or (t.role='teacher' and exists(
     select from public.classroom_members a join public.classroom_members b using(classroom_id,school_id)
     where a.school_id=sid and a.profile_id=l.student_id and a.role='student' and b.profile_id=t.id and b.role='teacher'))))
   then raise exception 'Denied' using errcode='42501'; end if;
  insert into school_private.messenger_rooms(school_id,parent_id,student_id,staff_id)
   values(sid,case when op='family' then (args->>'parent')::uuid end,
   case when op='family' then (args->>'student')::uuid end,case when op='family' then (args->>'staff')::uuid end)
   returning id into rid;
  -- Access remains dormant unless the live roster confirms every relationship.
 else rid:=(args->>'room')::uuid; end if;
 if op not in ('staff','family') then
  select * into r from school_private.messenger_access where id=rid;
  if not found then
   -- A family report grants administrators access only to the flagged item.
   if op in ('resolve','remove') and school_private.is_school_admin(sid) and exists(
     select from school_private.open_message_reports where school_id=sid and room=rid and message=(args->>'id')::bigint)
   then r.moderator:=true;
   else raise exception 'Denied' using errcode='42501'; end if;
  end if;
 end if;
 if op='history' then
  select coalesce(jsonb_agg(page.item order by page.id desc),'[]') into result from (
   select x.id,jsonb_build_object('id',x.id::text,'sent',x.sent,'edited',x.edited,'reply',x.reply::text,
    'author',p.display_name,'mine',coalesce(x.author=me,false),'body',x.body,'format',x.format,'pinned',x.pinned,
    'reported',r.moderator and exists(select from school_private.open_message_reports l where l.message=x.id),
    'reactions',(select coalesce(jsonb_object_agg(k.reaction,k.n),'{}') from
     (select reaction,count(*) n from school_private.message_reactions where message=x.id group by reaction) k),
    'reaction',(select reaction from school_private.message_reactions where message=x.id and member=me)) item
   from school_private.messages x left join public.school_profiles p on p.id=x.author and p.school_id=sid
   where x.room=rid and not x.removed and x.id<coalesce((args->>'before')::bigint,9223372036854775807)
    and strpos(lower(x.body),lower(left(coalesce(args->>'q',''),80)))>0
    and (not coalesce((args->>'pinned')::boolean,false) or x.pinned)
   order by x.id desc limit 40) page;
  return result;
 end if;

 if op='preferences' then
  insert into school_private.message_state(member,room,notify,push)
   values(me,rid,(args->>'notify')::boolean,(args->>'push')::boolean)
   on conflict(member,room) do update set notify=excluded.notify,push=excluded.push;
  return '{"ok":true}';
 end if;
 if op not in ('staff','family','send','edit','remove','react','pin','report','resolve','seen','download')
 then raise exception 'Unknown operation' using errcode='22023'; end if;
 if op not in ('download','seen') then
  perform pg_advisory_xact_lock(92,hashtext(me::text));
  perform pg_advisory_xact_lock(93,hashtext(rid::text));
 end if;
 if op='send' then
  if r.writable is not true then raise exception 'Denied' using errcode='42501'; end if;
  select id into mid from school_private.messages where room=rid and author=me and nonce=(args->>'nonce')::uuid;
  if found then return jsonb_build_object('id',mid::text,'state','sent'); end if;
 elsif op not in ('staff','family') then
  select * into m from school_private.messages where id=(args->>'id')::bigint and room=rid and not removed;
  if not found then raise exception 'Denied' using errcode='42501'; end if;
  mid:=m.id;
  if op='download' then
   if m.attachment is null then raise exception 'Denied' using errcode='42501'; end if;
   return jsonb_build_object('format',m.format,'data',encode(m.attachment,'base64'));
  elsif op='seen' then
   insert into school_private.message_state(member,room,seen) values(me,rid,mid)
    on conflict(member,room) do update set seen=greatest(school_private.message_state.seen,excluded.seen);
   return '{"ok":true}';
  end if;
 end if;
 if (select count(*) from school_private.message_log where actor=me and happened>clock_timestamp()-interval '1 hour')>=60
 then raise exception 'Limit reached' using errcode='P0429'; end if;
 if op in ('edit','send') then
  content:=trim(args->>'body');
  if r.writable is not true or (op='edit' and m.author is distinct from me)
   then raise exception 'Denied' using errcode='42501'; end if;
  if not school_private.community_text_allowed(content) or length(content)>2000
   then raise exception 'Invalid content' using errcode='22023'; end if;
 end if;
 if op='send' then
  if args->>'reply' is not null and not exists(select from school_private.messages where room=rid
    and id=(args->>'reply')::bigint and not removed and reply is null)
   then raise exception 'Invalid reply' using errcode='42501'; end if;
  if args ? 'format' or args ? 'data' then
   if school_private.my_role() not in ('teacher','admin') then raise exception 'Denied' using errcode='42501'; end if;
   file_bytes:=school_private.message_file(args->>'format',args->>'data');
  end if;
  insert into school_private.messages(room,author,nonce,body,reply,format,attachment)
   values(rid,me,(args->>'nonce')::uuid,content,(args->>'reply')::bigint,args->>'format',file_bytes) returning id into mid;
 elsif op='edit' then
  old_body:=m.body;
  update school_private.messages set body=content,edited=clock_timestamp() where id=mid;
 elsif op='remove' and (r.moderator or m.author=me) then
  old_body:=m.body;
  update school_private.messages set removed=true,body='[removed]',attachment=null,format=null where id=mid;
 elsif op='react' then
  delete from school_private.message_reactions where message=mid and member=me;
  if args->>'reaction' is not null then
   insert into school_private.message_reactions values(mid,me,args->>'reaction');
  end if;
 elsif op='pin' and r.moderator then
  update school_private.messages set pinned=(args->>'value')::boolean where id=mid;
 elsif op not in ('staff','family','report') and not (op='resolve' and r.moderator) then
  raise exception 'Denied' using errcode='42501';
 end if;
 insert into school_private.message_log(school_id,room,message,actor,operation,previous_body)
 values(sid,rid,mid,me,op,old_body);
 insert into public.messenger_signals values(rid,gen_random_uuid())
 on conflict(room) do update set revision=excluded.revision;
 return case when op='send' then jsonb_build_object('id',mid::text,'state','sent')
  when op in ('staff','family') then jsonb_build_object('room',rid) else '{"ok":true}'::jsonb end;
end $$;
revoke all on function public.messenger(text,jsonb) from public,anon;
grant execute on function public.messenger(text,jsonb) to authenticated;
