-- Batch 6 uses only existing verified rosters and academic teaching scopes.
alter table public.school_assignments add column secretary_release date;
alter table public.school_assignments add column secretary_rubric text;
create table school_private.secretary_actions (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null references public.school_profiles,
  classroom uuid not null references public.classrooms,
  kind text not null check (kind in ('homework','announcement','quiz','scheduled','revision','lesson','reminder','parent','feedback')),
  payload jsonb not null,
  state text not null default 'pending' check (state in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  result uuid
);
create index secretary_teacher_history on school_private.secretary_actions(teacher,created_at desc);
create table school_private.secretary_audit (
  action_id uuid references school_private.secretary_actions,
  actor uuid not null references public.school_profiles,
  transition text not null check (transition in ('proposed','approved','rejected')),
  at timestamptz not null default clock_timestamp()
);
create index secretary_audit_action on school_private.secretary_audit(action_id);
create table school_private.secretary_work (
  assignment uuid references public.school_assignments on delete cascade,
  student uuid references public.school_profiles on delete cascade,
  response text not null,
  feedback text,
  grade smallint check (grade between 0 and 100),
  primary key(assignment,student)
);
create table school_private.secretary_quota (
  actor uuid references public.school_profiles on delete cascade,
  bucket timestamptz,
  requests integer not null,
  primary key(actor,bucket)
);
revoke all on school_private.secretary_actions,school_private.secretary_audit,school_private.secretary_work,school_private.secretary_quota from public,anon,authenticated;

create or replace function school_private.can_read_assignment(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.school_assignments a join public.classrooms c on c.id=a.classroom_id
 where a.id=p_assignment and school_private.can_read_class(c.id) and (
  school_private.is_school_admin(c.school_id)
  or (school_private.teaches(c.id) and (a.combination_id is null or school_private.academic_teaches(a.combination_id,a.subject)))
  or ((a.secretary_release is null or a.secretary_release <= (now() at time zone 'Asia/Kolkata')::date) and (
    (school_private.my_role()='student' and school_private.student_assignment_scope(auth.uid(),c.grade,a.combination_id,a.subject))
    or exists(select 1 from public.parent_students l join public.classroom_members m on m.profile_id=l.student_id and m.classroom_id=c.id
      where l.parent_id=auth.uid() and school_private.student_assignment_scope(l.student_id,c.grade,a.combination_id,a.subject))
  ))
 ))
$$;

create function school_private.secretary_submission_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not school_private.can_read_assignment(new.assignment_id) or exists (
    select 1 from public.school_assignments a where a.id=new.assignment_id and a.secretary_rubric is not null
    and not exists(select 1 from school_private.secretary_work w where w.assignment=new.assignment_id and w.student=new.student_id)
  ) then raise exception 'Assignment unavailable or requires a written response' using errcode='42501'; end if;
  return new;
end $$;
create trigger secretary_submission_guard before insert on public.assignment_submissions
  for each row execute function school_private.secretary_submission_guard();
revoke execute on function school_private.secretary_submission_guard() from public,anon,authenticated;

create function school_private.secretary_teacher_scope(p_room uuid,p_combination uuid,p_subject text) returns boolean
language sql stable security definer set search_path='' as $$
select coalesce(school_private.my_role()='teacher' and school_private.teaches(p_room) and
  (p_combination is null or exists(select 1 from public.academic_combinations a join public.classrooms c
     on c.school_id=a.school_id and c.grade=a.grade where c.id=p_room and a.id=p_combination
     and p_subject=any(a.subjects) and school_private.academic_teaches(a.id,p_subject))),false)
$$;
revoke execute on function school_private.secretary_teacher_scope(uuid,uuid,text) from public,anon,authenticated;

create function public.secretary_reserve(p_room uuid,p_combination uuid,p_subject text) returns void
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  if not school_private.secretary_teacher_scope(p_room,p_combination,p_subject) then
    raise exception 'Teacher assignment required' using errcode='42501';
  end if;
  insert into school_private.secretary_quota values(auth.uid(),date_trunc('hour',now()),1)
  on conflict(actor,bucket) do update set requests=school_private.secretary_quota.requests+1
  where school_private.secretary_quota.requests<20 returning requests into n;
  if n is null then raise exception 'Hourly secretary limit reached' using errcode='P0429'; end if;
end $$;

create function public.secretary_action(p_operation text,p_id uuid default null,p_kind text default null,p_room uuid default null,p_payload jsonb default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  a school_private.secretary_actions%rowtype;
  v_combination uuid; v_subject text; v_title text; v_body text; v_due date; v_release date; v_rubric text;
  v_channel school_private.community_channels%rowtype; v_result uuid; v_student uuid; v_assignment uuid; v_state text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if school_private.my_role() is distinct from 'teacher' then raise exception 'Teacher required' using errcode='42501'; end if;
  if p_operation='propose' then
    perform public.secretary_reserve(p_room,nullif(p_payload->>'combination','')::uuid,p_payload->>'subject');
    if p_kind is null or p_kind not in ('homework','announcement','quiz','scheduled','revision','lesson','reminder','parent','feedback') then
      raise exception 'Unknown action' using errcode='22023';
    end if;
  elsif p_operation in ('approve','reject') then
    select * into a from school_private.secretary_actions where id=p_id and teacher=auth.uid() for update;
    if not found or not school_private.teaches(a.classroom) then raise exception 'Draft unavailable' using errcode='42501'; end if;
    if a.state<>'pending' then raise exception 'Draft already reviewed' using errcode='22023'; end if;
    if p_operation='reject' then
      update school_private.secretary_actions set state='rejected' where id=a.id;
      insert into school_private.secretary_audit(action_id,actor,transition) values(a.id,auth.uid(),'rejected');
      return a.id;
    end if;
    p_kind:=a.kind; p_room:=a.classroom;
  else raise exception 'Unknown operation' using errcode='22023';
  end if;

  if jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>14500 or exists (
    select 1 from jsonb_each(p_payload) f where f.key not in
      ('title','body','due','release','rubric','question','first','second','third','answer','combination','subject','channel','student','assignment','grade','period','periodStart')
      or jsonb_typeof(f.value)<>'string'
      or (f.key in ('title','body','rubric','question','first','second','third') and f.value#>>'{}'<>''
        and (not school_private.community_text_allowed(f.value#>>'{}') or f.value#>>'{}' ~*
          '(ignore|override|disregard|forget).{0,64}(instruction|prompt|system|rule)|jailbreak|developer mode|अनुदेशों को अनदेखा|सूचना दुर्लक्षित'))
  ) then raise exception 'Invalid draft' using errcode='22023'; end if;
  v_title:=trim(p_payload->>'title'); v_body:=trim(p_payload->>'body'); v_subject:=p_payload->>'subject';
  v_combination:=nullif(p_payload->>'combination','')::uuid;
  if not school_private.secretary_teacher_scope(p_room,v_combination,v_subject)
    then raise exception 'Teacher scope unavailable' using errcode='42501'; end if;
  if not coalesce(char_length(v_title) between 1 and 80 and char_length(v_body) between 1 and 1000,false)
    or char_length(coalesce(p_payload->>'rubric',''))>700 then raise exception 'Invalid title, body or rubric' using errcode='22023'; end if;
  if p_operation='propose' then
    insert into school_private.secretary_actions(teacher,classroom,kind,payload) values(auth.uid(),p_room,p_kind,p_payload) returning id into p_id;
    v_state:='proposed';
  else
    v_state:='approved';
    v_due:=nullif(p_payload->>'due','')::date;
    v_release:=nullif(p_payload->>'release','')::date;
    if p_kind in ('homework','quiz','scheduled','revision') then
      if v_due is null or v_due<v_today or (p_kind='scheduled' and (v_release is null or v_release<v_today or v_release>v_due)) then
        raise exception 'Review release and deadline' using errcode='22023';
      end if;
      if p_kind='quiz' and (not coalesce(char_length(p_payload->>'question') between 1 and 200,false)
        or not coalesce(p_payload->>'answer' in ('0','1','2'),false)) then raise exception 'Review quiz and answer' using errcode='22023'; end if;
      if v_combination is null then
        if exists(select 1 from public.classrooms where id=p_room and grade>=11) or
          exists(select 1 from public.academic_teaching t join public.academic_combinations o on o.id=t.combination_id
            join public.classrooms c on c.grade=o.grade and c.school_id=o.school_id
            where c.id=p_room and t.teacher_id=auth.uid()) then
          raise exception 'Select a verified subject assignment' using errcode='42501';
        end if;
        v_result:=public.publish_school_assignment(p_room,v_title,v_subject,v_due,v_body,
          case when p_kind='quiz' then p_payload->>'question' end,
          array[p_payload->>'first',p_payload->>'second',p_payload->>'third'],(p_payload->>'answer')::smallint);
      else
        v_result:=public.publish_scoped_assignment(p_room,v_combination,v_title,v_subject,v_due,v_body,
          case when p_kind='quiz' then p_payload->>'question' end,
          array[p_payload->>'first',p_payload->>'second',p_payload->>'third'],(p_payload->>'answer')::smallint);
      end if;
      if p_kind<>'quiz' then
        v_rubric:=coalesce(nullif(trim(p_payload->>'rubric'),''),'Accuracy, reasoning and clarity');
        update public.school_assignments set secretary_release=case when p_kind='scheduled' then v_release end,secretary_rubric=v_rubric where id=v_result;
      end if;
    elsif p_kind in ('announcement','reminder') then
      select * into v_channel from school_private.community_channels where id=nullif(p_payload->>'channel','')::uuid;
      if v_channel.id is null or not school_private.community_moderator(v_channel) then raise exception 'Channel unavailable' using errcode='42501'; end if;
      if p_kind='reminder' and (v_due is null or v_due<v_today) then raise exception 'Review event date' using errcode='22023'; end if;
      v_result:=(public.community_mutate('post',jsonb_strip_nulls(jsonb_build_object('channel',v_channel.id,'kind','announcement','body',v_title||E'\n'||v_body,
        'date',case when p_kind='reminder' then v_due end,'title',v_title,
        'eventKind',case when p_kind='reminder' and v_title~*'(exam|परीक्षा)' then 'exam' else 'reminder' end)))->>'id')::uuid;
    elsif p_kind='parent' then
      v_student:=nullif(p_payload->>'student','')::uuid;
      if not exists(select 1 from public.classroom_members where classroom_id=p_room and profile_id=v_student and role='student') then
        raise exception 'Learner unavailable' using errcode='42501'; end if;
      if not coalesce(p_payload->>'period' in ('weekly','monthly'),false) then raise exception 'Review period unavailable' using errcode='22023'; end if;
      p_payload:=jsonb_set(p_payload,'{periodStart}',to_jsonb(v_today-case when p_payload->>'period'='weekly' then 6 else 29 end));
    elsif p_kind='feedback' then
      v_student:=nullif(p_payload->>'student','')::uuid;
      v_assignment:=nullif(p_payload->>'assignment','')::uuid;
      if not exists(select 1 from public.school_assignments s where s.id=v_assignment and s.classroom_id=p_room
          and school_private.secretary_teacher_scope(s.classroom_id,s.combination_id,s.subject)) then
        raise exception 'Assignment unavailable' using errcode='42501'; end if;
      update school_private.secretary_work set feedback=v_body,grade=nullif(p_payload->>'grade','')::smallint
      where assignment=v_assignment and student=v_student returning assignment into v_result;
      if not found then raise exception 'Submission unavailable' using errcode='42501'; end if;
    end if;
    update school_private.secretary_actions set state='approved',payload=p_payload,result=v_result where id=p_id;
  end if;
  insert into school_private.secretary_audit(action_id,actor,transition) values(p_id,auth.uid(),v_state);
  return p_id;
end $$;

create function public.secretary_submit(p_assignment uuid,p_response text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if school_private.my_role() is distinct from 'student' or not school_private.can_read_assignment(p_assignment)
     or not exists(select 1 from public.school_assignments a join public.classroom_members m on m.classroom_id=a.classroom_id
       where a.id=p_assignment and a.secretary_rubric is not null and m.profile_id=auth.uid() and m.role='student') then
    raise exception 'Homework unavailable' using errcode='42501';
  end if;
  if not school_private.community_text_allowed(p_response) or char_length(p_response)>3000 then
    raise exception 'Check your response' using errcode='22023';
  end if;
  insert into school_private.secretary_work(assignment,student,response) values(p_assignment,auth.uid(),trim(p_response));
  perform public.submit_school_assignment(p_assignment,null);
end $$;

create function public.secretary_evidence(p_room uuid,p_student uuid,p_period text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_since date; v_today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  if not school_private.secretary_teacher_scope(p_room,null,null) or not exists(
    select 1 from public.classroom_members m where m.classroom_id=p_room and m.profile_id=p_student and m.role='student'
  ) then raise exception 'Learner unavailable' using errcode='42501'; end if;
  if p_period is null or p_period not in ('weekly','monthly') then raise exception 'Unknown reporting period' using errcode='22023'; end if;
  v_since:=v_today-case when p_period='weekly' then 6 else 29 end;
  return (select jsonb_build_object('since',v_since,'due',count(*),'completed',count(s.submitted_at),
    'assessed',count(s.correct),'correct',count(*) filter(where s.correct),
    'writtenAssessed',count(w.grade),'averageGrade',round(avg(w.grade)),
    'strengths',coalesce(to_jsonb(array_agg(distinct a.subject) filter(where s.correct or w.grade>=75)),'[]'::jsonb),
    'review',coalesce(to_jsonb(array_agg(distinct a.subject) filter(where s.correct=false or w.grade<60 or s.submitted_at is null)),'[]'::jsonb))
    from public.school_assignments a join public.classrooms c on c.id=a.classroom_id
    left join public.assignment_submissions s on s.assignment_id=a.id and s.student_id=p_student
    left join school_private.secretary_work w on w.assignment=a.id and w.student=p_student
    where a.classroom_id=p_room and a.due_date between v_since and v_today and (a.secretary_release is null or a.secretary_release<=v_today)
    and school_private.secretary_teacher_scope(p_room,a.combination_id,a.subject)
    and (a.combination_id is not null or c.grade<=10)
    and school_private.student_assignment_scope(p_student,c.grade,a.combination_id,a.subject));
end $$;

create function public.secretary_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_role public.school_role:=school_private.my_role();
begin
  if v_role is null or v_role not in ('teacher','student','parent') then raise exception 'Workspace unavailable' using errcode='42501'; end if;
  return jsonb_build_object(
    'history', case when v_role='teacher' then coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('audit',
      (select jsonb_agg(jsonb_build_object('state',l.transition,'at',l.at) order by l.at) from school_private.secretary_audit l where l.action_id=a.id))
      order by a.created_at desc) from (select * from school_private.secretary_actions s where s.teacher=auth.uid()
        and school_private.teaches(s.classroom) order by s.created_at desc limit 100) a),'[]') else '[]' end,
    'homework',coalesce((select jsonb_agg(to_jsonb(row) order by row.due_date desc) from (
      select a.id,a.title,a.subject,a.instructions,a.due_date,a.secretary_rubric as rubric,a.classroom_id,a.combination_id,
        a.secretary_release as release,coalesce((select jsonb_agg(jsonb_build_object('id',m.profile_id,'name',p.display_name) order by p.display_name)
          from public.classroom_members m join public.school_profiles p on p.id=m.profile_id
          join public.classrooms c on c.id=m.classroom_id
          where m.classroom_id=a.classroom_id and m.role='student'
            and school_private.student_assignment_scope(m.profile_id,c.grade,a.combination_id,a.subject)
            and (v_role='teacher' or (v_role='parent' and exists(select 1 from public.parent_students l
              where l.parent_id=auth.uid() and l.student_id=m.profile_id)))), '[]') as eligible,coalesce((select jsonb_agg(jsonb_build_object(
          'student',w.student,'name',p.display_name,'response',w.response,'feedback',w.feedback,'grade',w.grade,'submitted',s.submitted_at))
          from school_private.secretary_work w join public.school_profiles p on p.id=w.student
          join public.assignment_submissions s on s.assignment_id=w.assignment and s.student_id=w.student
          where w.assignment=a.id and school_private.can_read_submission(a.id,w.student)),'[]') as work
      from public.school_assignments a where a.secretary_rubric is not null and school_private.can_read_assignment(a.id)
      order by a.due_date desc limit 100) row),'[]'),
    'reports',case when v_role='parent' then coalesce((select jsonb_agg(to_jsonb(row) order by row.created_at desc) from (
      select a.id,a.created_at,a.payload->>'title' title,a.payload->>'body' body,
        a.payload->>'period' period,a.payload->>'periodStart' as "periodStart",p.display_name as learner
      from school_private.secretary_actions a join public.parent_students l on l.student_id::text=a.payload->>'student' and l.parent_id=auth.uid()
      join public.school_profiles p on p.id=l.student_id
      where a.kind='parent' and a.state='approved' order by a.created_at desc limit 100) row),'[]') else '[]' end,
    'gaps',case when v_role='student' then coalesce((select jsonb_agg(to_jsonb(row) order by row.missed desc,row.lesson_id) from (
      select a.lesson_id,k.grade,k.stream,k.subject,count(*) as attempts,count(*) filter(where not a.correct) as missed
      from public.academic_attempts a join public.academic_enrollments e on e.student_id=a.student_id and e.combination_id=a.combination_id
      join school_private.academic_answer_keys k on k.lesson_id=a.lesson_id where a.student_id=auth.uid()
      and a.created_at>=now()-interval '30 days' group by a.lesson_id,k.grade,k.stream,k.subject
      having count(*) filter(where not a.correct)>0 order by missed desc,a.lesson_id limit 5) row),'[]') else '[]' end
  );
end $$;

revoke execute on function public.secretary_reserve(uuid,uuid,text), public.secretary_action(text,uuid,text,uuid,jsonb),
 public.secretary_submit(uuid,text), public.secretary_workspace(), public.secretary_evidence(uuid,uuid,text) from public,anon;
grant execute on function public.secretary_reserve(uuid,uuid,text), public.secretary_action(text,uuid,text,uuid,jsonb),
 public.secretary_submit(uuid,text), public.secretary_workspace(), public.secretary_evidence(uuid,uuid,text) to authenticated;
