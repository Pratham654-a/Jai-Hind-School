-- A classroom is the stable division roster. Its optional label avoids changing old roster names.
alter table public.classrooms add column division text check (char_length(trim(division)) between 1 and 40);
create unique index classrooms_division_per_grade on public.classrooms(school_id,grade,lower(division)) where division is not null;
revoke all on auth.users from anon,authenticated;

create table school_private.community_channels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  kind text not null check (kind in ('school','division','stream','subject')),
  name text not null check (char_length(name) between 1 and 80),
  classroom_id uuid,
  grade smallint check (grade between 5 and 12),
  stream text,
  academic_year text,
  subject text,
  staff_only boolean not null default false,
  foreign key (classroom_id,school_id) references public.classrooms(id,school_id),
  check (
    (kind='school' and classroom_id is null and grade is null and stream is null and academic_year is null and subject is null and staff_only)
    or (kind='division' and classroom_id is not null and grade is null and stream is null and academic_year is null and subject is null)
    or (kind in ('stream','subject') and classroom_id is null and grade is not null and stream is not null
      and academic_year is not null and academic_year ~ '^20[0-9]{2}–[0-9]{2}$'
      and ((grade<=10 and stream='General') or (grade>=11 and stream in ('Science','Commerce','Arts')))
      and ((kind='stream' and grade>=11 and subject is null) or (kind='subject' and subject is not null and school_private.valid_academic_subject(stream,subject))))
  ),
  unique nulls not distinct (school_id,kind,classroom_id,grade,stream,academic_year,subject)
);
create table school_private.community_posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references school_private.community_channels(id),
  author_id uuid references public.school_profiles(id) on delete set null,
  parent_id uuid,
  body text not null check (char_length(body) between 1 and 2000),
  kind text not null check (kind in ('question','reply','announcement')),
  anonymous boolean not null default false,
  pinned boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  unique (channel_id,id),
  foreign key(channel_id,parent_id) references school_private.community_posts(channel_id,id)
);
create index community_posts_channel_time on school_private.community_posts(channel_id,created_at desc);
create table school_private.community_seen (
  member_id uuid references public.school_profiles(id) on delete cascade,
  channel_id uuid references school_private.community_channels(id),
  seen_at timestamptz not null,
  primary key(member_id,channel_id)
);
create table school_private.community_ack (
  member_id uuid references public.school_profiles(id) on delete cascade,
  post_id uuid references school_private.community_posts(id),
  primary key(member_id,post_id)
);
create table school_private.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.school_profiles(id) on delete cascade,
  post_id uuid not null references school_private.community_posts(id),
  reason text not null check (reason in ('bullying','contact information','inappropriate content','other')),
  resolved boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  unique(reporter_id,post_id)
);
create index community_reports_post on school_private.community_reports(post_id);
create table school_private.community_resources (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references school_private.community_channels(id),
  title text not null check (char_length(title) between 1 and 80),
  chapter text not null check (char_length(chapter) between 1 and 80),
  category text not null check (category in ('worksheet','notes','study material')),
  bytes bytea not null check (octet_length(bytes) between 10 and 1048576 and substring(bytes from 1 for 5)=decode('255044462d','hex')),
  created_at timestamptz not null default clock_timestamp()
);
create index community_resources_channel on school_private.community_resources(channel_id,created_at desc);
create table school_private.community_events (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references school_private.community_channels(id),
  post_id uuid references school_private.community_posts(id),
  title text not null check (char_length(title) between 1 and 100),
  kind text not null check (kind in ('homework','exam','practical','holiday','event','reminder')),
  event_date date not null
);
create index community_events_channel_date on school_private.community_events(channel_id,event_date);
create table school_private.community_rate (
  profile_id uuid references public.school_profiles(id) on delete cascade,
  bucket timestamptz,
  requests integer not null check (requests between 1 and 20),
  primary key(profile_id,bucket)
);
create table school_private.community_audit (
  id bigint generated always as identity primary key,
  school_id uuid not null references public.schools(id),
  actor_id uuid references public.school_profiles(id) on delete set null,
  action text not null,
  channel_id uuid not null references school_private.community_channels(id),
  item_id uuid,
  created_at timestamptz not null default clock_timestamp()
);
create index community_audit_school_time on school_private.community_audit(school_id,created_at desc);

-- All communication data is reachable only through checked functions.
revoke all on all tables in schema school_private from public,anon,authenticated;

create function school_private.community_text_allowed(p_text text) returns boolean
language sql immutable set search_path = '' as $$
select coalesce(length(trim(p_text))>0 and
  regexp_replace(translate(normalize(p_text,NFKC), U&'\200B\200C\200D\2060\FEFF', ''), '\m20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])\M', ' [date] ', 'g') !~*
  '(https?://|www\.|@[[:alnum:]_.-]+|[[:alnum:]._%+-]+[[:space:]]*(@|\(at\)|\[at\])[[:space:]]*[[:alnum:].-]+|([+]?([[:digit:]०-९][[:space:]().-]*){8,})|\m(my address|home address|my phone|phone number|whatsapp number|contact me|street address|i live at|kill yourself|nobody likes you|you are worthless|send nudes|i will hurt you)\M|मेरा पता|माझा पत्ता|मेरा नंबर|माझा नंबर|फोन नंबर|मोबाइल नंबर|नालायक|तुझा नंबर|तेरा नंबर|तुम्हारा नंबर)',false)
$$;
-- Compare a trusted account against a school's roster. No external memberships or invitations exist.
create function school_private.community_scope(p_profile uuid,p_channel school_private.community_channels,p_role public.school_role)
returns boolean language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.school_profiles p where p.id=p_profile and p.school_id=p_channel.school_id and p.role=p_role)
 and case
  when p_channel.kind='school' then true
  when p_channel.kind='division' then exists(select 1 from public.classroom_members m
    where m.profile_id=p_profile and m.classroom_id=p_channel.classroom_id and m.role=p_role)
  when p_role='student' then exists(select 1 from public.academic_enrollments e join public.academic_combinations c on c.id=e.combination_id
    where e.student_id=p_profile and c.school_id=p_channel.school_id and c.grade=p_channel.grade and c.stream=p_channel.stream
    and c.academic_year=p_channel.academic_year and (p_channel.subject is null or p_channel.subject=any(c.subjects))
    and school_private.grade_member(p_profile,c.grade,'student'))
  when p_role='teacher' then exists(select 1 from public.academic_teaching t join public.academic_combinations c on c.id=t.combination_id
    where t.teacher_id=p_profile and c.school_id=p_channel.school_id and c.grade=p_channel.grade and c.stream=p_channel.stream
    and c.academic_year=p_channel.academic_year and t.subject=any(c.subjects) and (p_channel.subject is null or p_channel.subject=t.subject)
    and school_private.grade_member(p_profile,c.grade,'teacher'))
  else false end
$$;
create function school_private.community_moderator(p_channel school_private.community_channels)
returns boolean language sql stable security definer set search_path = '' as $$
select school_private.is_school_admin(p_channel.school_id)
  or (school_private.my_role()='teacher' and school_private.community_scope(auth.uid(),p_channel,'teacher'))
$$;
create function school_private.community_read(p_channel school_private.community_channels,p_calendar boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
select coalesce(p_channel.school_id=school_private.my_school() and case school_private.my_role()
  when 'admin' then true
  when 'teacher' then school_private.community_scope(auth.uid(),p_channel,'teacher')
  when 'student' then school_private.community_scope(auth.uid(),p_channel,'student')
  when 'parent' then p_channel.kind='school' or (p_calendar and exists(select 1 from public.parent_students l
    where l.parent_id=auth.uid() and school_private.community_scope(l.student_id,p_channel,'student')))
  else false end,false)
$$;

create function public.community_groups() returns jsonb
language sql stable security definer set search_path = '' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'kind',g.kind,'subject',g.subject,
  'staffOnly',g.staff_only,'moderator',school_private.community_moderator(g),'canPost',
    school_private.community_moderator(g) or (school_private.my_role()='student' and not g.staff_only),
  'unread',(select count(*) from school_private.community_posts p
    where p.channel_id=g.id and not p.hidden and (p.parent_id is null or exists(select 1 from school_private.community_posts root where root.id=p.parent_id and not root.hidden))
    and p.author_id is distinct from auth.uid() and p.created_at>
    coalesce((select seen_at from school_private.community_seen s where s.channel_id=g.id and s.member_id=auth.uid()),'-infinity')))
  order by g.kind,g.name),'[]'::jsonb)
from school_private.community_channels g where school_private.community_read(g)
$$;

create function public.community_feed(p_channel uuid,p_search text default '',p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g school_private.community_channels%rowtype; moderator boolean; result jsonb;
begin
  select * into g from school_private.community_channels where id=p_channel;
  if not school_private.community_read(g) then raise exception 'Community access denied' using errcode='42501'; end if;
  moderator:=school_private.community_moderator(g);
  select jsonb_build_object('posts', coalesce((
    select jsonb_agg(jsonb_build_object('id',r.id,'parentId',r.parent_id,'body',r.body,'kind',r.kind,
      'anonymous',r.anonymous,'pinned',r.pinned,'hidden',r.hidden,'createdAt',r.created_at,
      'author',case when r.anonymous and not moderator then 'Anonymous learner'
        when school_private.community_text_allowed(u.display_name) then u.display_name else 'School member' end,
      'acknowledged',exists(select 1 from school_private.community_ack a where a.post_id=r.id and a.member_id=auth.uid()),
      'acknowledgements',case when moderator and r.kind='announcement' then
        (select count(*) from school_private.community_ack a where a.post_id=r.id) else null end)
      order by r.created_at desc,r.id)
    from (select p.* from school_private.community_posts p where p.channel_id=g.id and (moderator or not p.hidden)
      and (moderator or p.parent_id is null or exists(select 1 from school_private.community_posts root where root.id=p.parent_id and not root.hidden))
      and (p_before is null or p.created_at<p_before) and strpos(lower(p.body),lower(coalesce(left(p_search,80),'')))>0
      order by p.created_at desc,p.id limit 50) r left join public.school_profiles u on u.id=r.author_id
  ),'[]'::jsonb),'resources',coalesce((
    select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'chapter',r.chapter,'category',r.category,'size',octet_length(r.bytes)) order by r.created_at desc)
    from (select * from school_private.community_resources where channel_id=g.id order by created_at desc limit 50) r
  ),'[]'::jsonb),'reports',case when moderator then coalesce((
    select jsonb_agg(jsonb_build_object('id',r.id,'postId',r.post_id,'reason',r.reason,'body',r.body,
      'author',case when school_private.community_text_allowed(u.display_name) then u.display_name else 'School member' end) order by r.created_at)
    from (select a.*,p.body,p.author_id from school_private.community_reports a join school_private.community_posts p on p.id=a.post_id
      where p.channel_id=g.id and not a.resolved order by a.created_at limit 50) r left join public.school_profiles u on u.id=r.author_id
  ),'[]'::jsonb) else '[]'::jsonb end) into result;
  return result;
end $$;

create function public.community_calendar() returns jsonb
language sql stable security definer set search_path = '' as $$
select coalesce(jsonb_agg(to_jsonb(r) order by r.date,r.title),'[]'::jsonb) from (
  select e.id,e.title,e.kind,e.event_date as date,g.name as channel
  from school_private.community_events e join school_private.community_channels g on g.id=e.channel_id
  where school_private.community_read(g,true) and (e.post_id is null or exists(
    select 1 from school_private.community_posts p where p.id=e.post_id and not p.hidden))
  union all
  select a.id,a.title,'homework',a.due_date,c.name from public.school_assignments a
  join public.classrooms c on c.id=a.classroom_id where school_private.can_read_assignment(a.id)
  order by date desc limit 200
) r
$$;

create function public.community_audit_log() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
 if school_private.my_role() is distinct from 'admin' then raise exception 'Administrator access required' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'action',r.action,'date',r.created_at,'channel',r.name)
    order by r.id desc) from (select a.*,g.name from school_private.community_audit a join school_private.community_channels g on g.id=a.channel_id
    where a.school_id=school_private.my_school() order by a.id desc limit 100) r),'[]'::jsonb);
end $$;

create function public.community_download(p_resource uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare result text;
begin
 select encode(r.bytes,'base64') into result from school_private.community_resources r
 join school_private.community_channels g on g.id=r.channel_id where r.id=p_resource and school_private.community_read(g);
 if result is null then raise exception 'Resource access denied' using errcode='42501'; end if;
 return result;
end $$;

create function public.community_mutate(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid:=auth.uid(); v_school uuid:=school_private.my_school(); v_role public.school_role:=school_private.my_role();
  g school_private.community_channels%rowtype; p school_private.community_posts%rowtype;
  v_group uuid; v_item uuid; v_parent uuid; v_text text; v_type text; v_mode text;
  v_title text; v_chapter text; v_date date; v_bytes bytea; v_reserved integer;
  v_moderator boolean; v_anonymous boolean;
begin
  if v_actor is null or v_school is null then raise exception 'School sign-in required' using errcode='42501'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>1480000 then
    raise exception 'Invalid request' using errcode='22023';
  end if;
  if p_action <> 'create' then
    v_group:=(p_payload->>'channel')::uuid;
    select * into g from school_private.community_channels where id=v_group;
    if not school_private.community_read(g) then raise exception 'Community access denied' using errcode='42501'; end if;
    if p_action='seen' then
      -- Advance only through a visible message the caller actually received.
      select * into p from school_private.community_posts where id=(p_payload->>'post')::uuid and channel_id=g.id and not hidden
        and (parent_id is null or exists(select 1 from school_private.community_posts root where root.id=community_posts.parent_id and not root.hidden));
      if found then
        insert into school_private.community_seen values(v_actor,g.id,p.created_at)
          on conflict(member_id,channel_id) do update set seen_at=greatest(school_private.community_seen.seen_at,excluded.seen_at);
      end if;
      return jsonb_build_object('ok',true);
    end if;
  end if;
  insert into school_private.community_rate(profile_id,bucket,requests)
    values(v_actor,date_bin(interval '1 hour',statement_timestamp(),'2000-01-01T00:00:00Z'::timestamptz),1)
    on conflict(profile_id,bucket) do update set requests=school_private.community_rate.requests+1
      where school_private.community_rate.requests<20 returning requests into v_reserved;
  if v_reserved is null then raise exception 'Community rate limit reached' using errcode='P0429'; end if;

  if p_action='create' then
    if v_role is distinct from 'admin' then raise exception 'Administrator access required' using errcode='42501'; end if;
    v_mode:=p_payload->>'kind'; v_title:=trim(p_payload->>'name');
    if v_mode not in ('school','division','stream','subject') or not school_private.community_text_allowed(v_title)
      then raise exception 'Invalid channel details' using errcode='22023'; end if;
    if v_mode in ('stream','subject') and not exists(select 1 from public.academic_combinations c
      where c.school_id=v_school and c.grade=(p_payload->>'grade')::smallint and c.stream=p_payload->>'stream'
        and c.academic_year=p_payload->>'year' and (v_mode='stream' or (p_payload->>'subject')=any(c.subjects))) then
      raise exception 'Configure an academic offering first' using errcode='22023';
    end if;
    insert into school_private.community_channels(school_id,kind,name,classroom_id,grade,stream,academic_year,subject,staff_only)
      values(v_school,v_mode,v_title,case when v_mode='division' then (p_payload->>'classroom')::uuid end,
        case when v_mode in ('stream','subject') then (p_payload->>'grade')::smallint end,
        case when v_mode in ('stream','subject') then p_payload->>'stream' end,
        case when v_mode in ('stream','subject') then p_payload->>'year' end,
        case when v_mode='subject' then p_payload->>'subject' end,v_mode='school' or coalesce((p_payload->>'staffOnly')::boolean,false))
      returning id into v_group;
    insert into school_private.community_audit(school_id,actor_id,action,channel_id) values(v_school,v_actor,'create',v_group);
    return jsonb_build_object('id',v_group);
  end if;

  v_moderator:=school_private.community_moderator(g);
  if p_action in ('post','ack','report','pin','hide') then
    if p_payload->>'post' is not null then
      select * into p from school_private.community_posts where id=(p_payload->>'post')::uuid and channel_id=g.id;
    end if;
    if p_action='post' then
      if not v_moderator and (v_role is distinct from 'student' or g.staff_only) then
        raise exception 'Posting is restricted' using errcode='42501';
      end if;
      v_text:=trim(p_payload->>'body'); v_type:=p_payload->>'kind'; v_parent:=(p_payload->>'post')::uuid;
      v_anonymous:=coalesce((p_payload->>'anonymous')::boolean,false);
      if not school_private.community_text_allowed(v_text) or char_length(v_text)>2000 then
        raise exception 'Remove contact information, links or harmful language' using errcode='22023';
      end if;
      if (v_parent is not null and (p.id is null or p.hidden or p.parent_id is not null or v_type is distinct from 'reply'))
        or (v_parent is null and v_type is distinct from 'question' and v_type is distinct from 'announcement')
        or (v_type='announcement' and not v_moderator) or (v_anonymous and (v_role is distinct from 'student' or v_type is distinct from 'question'))
        or (g.kind='school' and v_type is distinct from 'announcement') then
        raise exception 'Invalid post type or thread' using errcode='42501';
      end if;
      insert into school_private.community_posts(channel_id,author_id,parent_id,body,kind,anonymous)
        values(g.id,v_actor,v_parent,v_text,v_type,v_anonymous) returning id into v_item;
      if p_payload->>'date' is not null then
        if v_type is distinct from 'announcement' or not v_moderator then
          raise exception 'Only staff announcements can add calendar dates' using errcode='42501';
        end if;
        v_title:=trim(p_payload->>'title');
        if not school_private.community_text_allowed(v_title) then raise exception 'Invalid calendar title' using errcode='22023'; end if;
        insert into school_private.community_events(channel_id,post_id,title,kind,event_date)
          values(g.id,v_item,v_title,p_payload->>'eventKind',(p_payload->>'date')::date);
      end if;
      if v_type='announcement' then
        insert into school_private.community_audit(school_id,actor_id,action,channel_id,item_id) values(v_school,v_actor,'announce',g.id,v_item);
      end if;
      return jsonb_build_object('id',v_item);
    end if;
    if p.id is null or (p.hidden and not v_moderator)
      or (not v_moderator and p.parent_id is not null and exists(select 1 from school_private.community_posts root where root.id=p.parent_id and root.hidden)) then
      raise exception 'Post access denied' using errcode='42501';
    end if;
    if p_action='ack' and p.kind='announcement' then
      insert into school_private.community_ack values(v_actor,p.id) on conflict do nothing;
      return jsonb_build_object('ok',true);
    end if;
    if p_action='report' then
      insert into school_private.community_reports(reporter_id,post_id,reason)
        values(v_actor,p.id,p_payload->>'reason') on conflict do nothing;
      return jsonb_build_object('ok',true);
    end if;
  end if;

  if not v_moderator then raise exception 'Moderator access required' using errcode='42501'; end if;
  if p_action='pin' then
    if p.parent_id is not null then raise exception 'Only threads can be pinned' using errcode='22023'; end if;
    update school_private.community_posts set pinned=coalesce((p_payload->>'value')::boolean,true) where id=p.id;
    v_item:=p.id;
  elsif p_action='hide' then
    update school_private.community_posts set hidden=coalesce((p_payload->>'value')::boolean,true) where id=p.id;
    v_item:=p.id;
  elsif p_action='resolve' then
    update school_private.community_reports r set resolved=true from school_private.community_posts entry
      where r.id=(p_payload->>'report')::uuid and entry.id=r.post_id and entry.channel_id=g.id returning r.id into v_item;
    if v_item is null then raise exception 'Report access denied' using errcode='42501'; end if;
  elsif p_action='restrict' then
    update school_private.community_channels set staff_only=(kind='school' or coalesce((p_payload->>'value')::boolean,true)) where id=g.id;
  elsif p_action='event' then
    v_title:=trim(p_payload->>'title'); v_date:=(p_payload->>'date')::date;
    if not school_private.community_text_allowed(v_title) then raise exception 'Invalid event title' using errcode='22023'; end if;
    insert into school_private.community_events(channel_id,title,kind,event_date)
      values(g.id,v_title,p_payload->>'eventKind',v_date) returning id into v_item;
  elsif p_action='resource' then
    v_title:=trim(p_payload->>'title'); v_chapter:=trim(p_payload->>'chapter');
    if not school_private.community_text_allowed(v_title) or not school_private.community_text_allowed(v_chapter)
      then raise exception 'Invalid resource title or chapter' using errcode='22023'; end if;
    v_bytes:=decode(p_payload->>'data','base64');
    -- Serialize capacity checks per channel. No file body is included in an audit entry.
    perform 1 from school_private.community_channels where id=g.id for update;
    if (select count(*) from school_private.community_resources where channel_id=g.id)>=100 then
      raise exception 'This channel resource library is full' using errcode='22023';
    end if;
    if octet_length(v_bytes)>1048576 or substring(v_bytes from 1 for 5) is distinct from decode('255044462d','hex')
      or position(decode('2525454f46','hex') in substring(v_bytes from greatest(1,octet_length(v_bytes)-1023)))=0 then
      raise exception 'Upload a PDF no larger than 1 MiB' using errcode='22023';
    end if;
    insert into school_private.community_resources(channel_id,title,chapter,category,bytes)
      values(g.id,v_title,v_chapter,p_payload->>'category',v_bytes) returning id into v_item;
  elsif p_action='remove-resource' then
    delete from school_private.community_resources where id=(p_payload->>'resource')::uuid and channel_id=g.id returning id into v_item;
    if v_item is null then raise exception 'Resource access denied' using errcode='42501'; end if;
  else raise exception 'Unknown action' using errcode='22023';
  end if;
  insert into school_private.community_audit(school_id,actor_id,action,channel_id,item_id) values(v_school,v_actor,p_action,g.id,v_item);
  return jsonb_build_object('id',v_item,'ok',true);
end $$;
revoke execute on function school_private.community_text_allowed(text),school_private.community_scope(uuid,school_private.community_channels,public.school_role),
  school_private.community_moderator(school_private.community_channels),school_private.community_read(school_private.community_channels,boolean)
  from public,anon,authenticated;
revoke execute on function public.community_groups(),public.community_feed(uuid,text,timestamptz),public.community_calendar(),
  public.community_audit_log(),public.community_download(uuid),public.community_mutate(text,jsonb) from public,anon;
grant execute on function public.community_groups(),public.community_feed(uuid,text,timestamptz),public.community_calendar(),
  public.community_audit_log(),public.community_download(uuid),public.community_mutate(text,jsonb) to authenticated;

create function public.community_set_division(p_classroom uuid,p_division text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if p_division is not null and not school_private.community_text_allowed(p_division) then
   raise exception 'Invalid division label' using errcode='22023';
 end if;
 update public.classrooms set division=nullif(trim(p_division),'') where id=p_classroom and school_private.is_school_admin(school_id);
 if not found then raise exception 'Division access denied' using errcode='42501'; end if;
end $$;
revoke execute on function public.community_set_division(uuid,text) from public,anon;
grant execute on function public.community_set_division(uuid,text) to authenticated;

-- Guard older publishing paths as well. Existing records are preserved for a school review.
create function school_private.community_protect_school_text() returns trigger
language plpgsql security definer set search_path = '' as $$
declare item text;
begin
 if tg_table_name='school_announcements' then
   if not school_private.community_text_allowed(new.title) or not school_private.community_text_allowed(new.body) then
     raise exception 'Remove contact details, links or harmful text' using errcode='22023'; end if;
 elsif tg_table_name='school_assignments' then
   if not school_private.community_text_allowed(new.title) or not school_private.community_text_allowed(new.instructions) then
     raise exception 'Remove contact details, links or harmful text' using errcode='22023'; end if;
 elsif tg_table_name='school_quizzes' then
   if not school_private.community_text_allowed(new.question) then raise exception 'Invalid quiz question' using errcode='22023'; end if;
   foreach item in array new.options loop
     if not school_private.community_text_allowed(item) then raise exception 'Invalid quiz option' using errcode='22023'; end if;
   end loop;
 elsif tg_table_name='school_profiles' then
   if not school_private.community_text_allowed(new.display_name) then raise exception 'Invalid display name' using errcode='22023'; end if;
 end if;
 return new;
end $$;
create trigger protect_announcement_text before insert or update of title,body on public.school_announcements
  for each row execute function school_private.community_protect_school_text();
create trigger protect_assignment_text before insert or update of title,instructions on public.school_assignments
  for each row execute function school_private.community_protect_school_text();
create trigger protect_quiz_text before insert or update of question,options on public.school_quizzes
  for each row execute function school_private.community_protect_school_text();
create trigger protect_display_name before insert or update of display_name on public.school_profiles
  for each row execute function school_private.community_protect_school_text();
revoke execute on function school_private.community_protect_school_text() from public,anon,authenticated;
