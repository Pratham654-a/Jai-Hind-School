-- Existing learner data and the original migration are retained.
create schema school_private;
revoke all on schema school_private from public, anon, authenticated;
grant usage on schema school_private to authenticated;

create type public.school_role as enum ('student', 'teacher', 'parent', 'admin');

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100)
);
create table public.school_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id),
  role public.school_role not null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  unique (id, school_id, role)
);
create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  grade smallint not null check (grade between 5 and 12),
  name text not null check (char_length(trim(name)) between 1 and 80),
  unique (id, school_id),
  unique (school_id, grade, name)
);
create table public.classroom_members (
  school_id uuid not null,
  classroom_id uuid not null,
  profile_id uuid not null,
  role public.school_role not null check (role in ('teacher', 'student')),
  primary key (classroom_id, profile_id),
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete cascade,
  foreign key (profile_id, school_id, role) references public.school_profiles(id, school_id, role) on delete cascade
);
create index classroom_members_by_profile on public.classroom_members(profile_id, classroom_id);

create table public.parent_students (
  school_id uuid not null,
  parent_id uuid not null,
  student_id uuid not null,
  parent_role public.school_role generated always as ('parent'::public.school_role) stored,
  student_role public.school_role generated always as ('student'::public.school_role) stored,
  primary key (parent_id, student_id),
  foreign key (parent_id, school_id, parent_role) references public.school_profiles(id, school_id, role) on delete cascade,
  foreign key (student_id, school_id, student_role) references public.school_profiles(id, school_id, role) on delete cascade
);
create index parent_students_by_student on public.parent_students(student_id);

create table public.school_assignments (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms(id) on delete restrict,
  author_id uuid references public.school_profiles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 80),
  subject text not null check (subject in ('Mathematics', 'Science', 'English', 'Social Studies')),
  due_date date not null,
  instructions text not null check (char_length(trim(instructions)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index assignments_by_class on public.school_assignments(classroom_id, due_date);
create table public.school_quizzes (
  assignment_id uuid primary key references public.school_assignments(id) on delete cascade,
  question text not null check (char_length(trim(question)) between 1 and 200),
  options text[] not null check (cardinality(options) = 3 and array_lower(options, 1) = 1)
);
create table school_private.quiz_answers (
  assignment_id uuid primary key references public.school_quizzes(assignment_id) on delete cascade,
  correct_option smallint not null check (correct_option between 0 and 2)
);
create table public.assignment_submissions (
  assignment_id uuid not null references public.school_assignments(id) on delete restrict,
  student_id uuid not null references public.school_profiles(id) on delete cascade,
  selected_option smallint check (selected_option between 0 and 2),
  correct boolean,
  submitted_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index submissions_by_student on public.assignment_submissions(student_id);
create table public.school_announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  author_id uuid references public.school_profiles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 80),
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index announcements_by_school on public.school_announcements(school_id, created_at desc);
alter table public.lesson_progress add column topic smallint not null default 0 check (topic between 0 and 1);
alter table public.lesson_progress drop constraint lesson_progress_pkey;
alter table public.lesson_progress add primary key (user_id, grade, subject, topic);
create table school_private.curriculum_answers (
  grade smallint not null check (grade between 5 and 12),
  subject text not null,
  topic smallint not null check (topic between 0 and 1),
  correct_option smallint not null check (correct_option between 0 and 2),
  primary key (grade, subject, topic)
);
create table school_private.tutor_usage (
  profile_id uuid not null references public.school_profiles(id) on delete cascade,
  bucket timestamptz not null,
  requests integer not null check (requests between 1 and 10),
  primary key (profile_id, bucket)
);

create function school_private.my_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select school_id from public.school_profiles where id = (select auth.uid())
$$;
create function school_private.my_role() returns public.school_role
language sql stable security definer set search_path = '' as $$
  select role from public.school_profiles where id = (select auth.uid())
$$;
create function school_private.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_school = school_private.my_school() and school_private.my_role() = 'admin', false)
$$;
create function school_private.teaches(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classroom_members where classroom_id = p_class and profile_id = (select auth.uid()) and role = 'teacher')
$$;
create function school_private.can_read_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classrooms c where c.id = p_class and (
      school_private.is_school_admin(c.school_id)
      or exists (select 1 from public.classroom_members m where m.classroom_id = c.id and m.profile_id = (select auth.uid()))
      or exists (select 1 from public.classroom_members m join public.parent_students l on l.student_id = m.profile_id
                 where m.classroom_id = c.id and l.parent_id = (select auth.uid()))
    )
  )
$$;
create function school_private.can_read_student(p_student uuid, p_grade smallint default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_profiles p where p.id = p_student and p.role = 'student' and (
      p.id = (select auth.uid()) or school_private.is_school_admin(p.school_id)
      or exists (select 1 from public.parent_students l where l.student_id = p.id and l.parent_id = (select auth.uid()))
      or exists (select 1 from public.classroom_members m join public.classrooms c on c.id = m.classroom_id
        where m.profile_id = p.id and (p_grade is null or c.grade = p_grade) and school_private.teaches(c.id))
    )
  )
$$;
create function school_private.can_read_assignment(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.school_assignments where id = p_assignment and school_private.can_read_class(classroom_id))
$$;
create function school_private.can_read_submission(p_assignment uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.school_assignments a join public.classrooms c on c.id = a.classroom_id
    where a.id = p_assignment and (
      p_student = (select auth.uid()) or school_private.is_school_admin(c.school_id) or school_private.teaches(c.id)
      or exists (select 1 from public.parent_students l where l.student_id = p_student and l.parent_id = (select auth.uid()))
    ))
$$;
revoke execute on all functions in schema school_private from public, anon;
grant execute on all functions in schema school_private to authenticated;

alter table public.schools enable row level security;
alter table public.school_profiles enable row level security;
alter table public.classrooms enable row level security;
alter table public.classroom_members enable row level security;
alter table public.parent_students enable row level security;
alter table public.school_assignments enable row level security;
alter table public.school_quizzes enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.school_announcements enable row level security;

revoke all on public.schools, public.school_profiles, public.classrooms, public.classroom_members, public.parent_students,
 public.school_assignments, public.school_quizzes, public.assignment_submissions, public.school_announcements,
 public.lesson_progress, public.study_goals from public, anon, authenticated;
revoke all on all tables in schema school_private from public, anon, authenticated;
grant select on public.schools, public.school_profiles, public.classrooms, public.classroom_members, public.parent_students,
 public.school_assignments, public.school_quizzes, public.assignment_submissions, public.school_announcements,
 public.lesson_progress to authenticated;
grant insert on public.classrooms, public.classroom_members, public.parent_students to authenticated;
grant delete on public.classroom_members, public.parent_students to authenticated;
grant select, insert, update, delete on public.study_goals to authenticated;

create policy school_visible on public.schools for select to authenticated using (id = (select school_private.my_school()));
create policy profile_visible on public.school_profiles for select to authenticated using (
  id = (select auth.uid()) or school_private.is_school_admin(school_id) or school_private.can_read_student(id)
);
create policy classroom_visible on public.classrooms for select to authenticated using (school_private.can_read_class(id));
create policy classroom_admin_create on public.classrooms for insert to authenticated with check (school_private.is_school_admin(school_id));
create policy membership_visible on public.classroom_members for select to authenticated using (
  profile_id = (select auth.uid()) or school_private.is_school_admin(school_id) or school_private.teaches(classroom_id)
);
create policy membership_admin_add on public.classroom_members for insert to authenticated with check (school_private.is_school_admin(school_id));
create policy membership_admin_remove on public.classroom_members for delete to authenticated using (school_private.is_school_admin(school_id));
create policy parent_link_visible on public.parent_students for select to authenticated using (
  parent_id = (select auth.uid()) or student_id = (select auth.uid()) or school_private.is_school_admin(school_id)
);
create policy parent_link_admin_add on public.parent_students for insert to authenticated with check (school_private.is_school_admin(school_id));
create policy parent_link_admin_remove on public.parent_students for delete to authenticated using (school_private.is_school_admin(school_id));
create policy assignment_visible on public.school_assignments for select to authenticated using (school_private.can_read_class(classroom_id));
create policy quiz_visible on public.school_quizzes for select to authenticated using (school_private.can_read_assignment(assignment_id));
create policy submission_visible on public.assignment_submissions for select to authenticated using (school_private.can_read_submission(assignment_id, student_id));
create policy announcement_visible on public.school_announcements for select to authenticated using (school_id = (select school_private.my_school()));

drop policy "Learners manage their own progress" on public.lesson_progress;
create policy progress_visible on public.lesson_progress for select to authenticated using (school_private.can_read_student(user_id, grade));
drop policy "Learners manage their own study goals" on public.study_goals;
create policy study_goal_visible on public.study_goals for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.parent_students l where l.student_id = user_id and l.parent_id = (select auth.uid()))
);
create policy study_goal_insert on public.study_goals for insert to authenticated with check (
  user_id = (select auth.uid()) and (select school_private.my_role()) = 'student'
);
create policy study_goal_update on public.study_goals for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select school_private.my_role()) = 'student');
create policy study_goal_delete on public.study_goals for delete to authenticated using (
  user_id = (select auth.uid()) and (select school_private.my_role()) = 'student'
);

create function public.publish_school_assignment(p_class uuid, p_title text, p_subject text, p_due date,
  p_instructions text, p_question text default null, p_options text[] default null, p_answer smallint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_assignment uuid; v_school uuid;
begin
  select school_id into v_school from public.classrooms where id = p_class;
  if not (school_private.teaches(p_class) or school_private.is_school_admin(v_school)) then
    raise exception 'Classroom access denied' using errcode = '42501';
  end if;
  if p_question is not null and (
      coalesce(cardinality(p_options), 0) <> 3 or p_answer is null or p_answer not between 0 and 2
      or exists (select 1 from unnest(p_options) item where item is null or char_length(trim(item)) not between 1 and 120)
      or (select count(distinct lower(trim(item))) from unnest(p_options) item) <> 3
    ) then raise exception 'Provide three distinct options and a valid answer' using errcode = '22023';
  end if;
  insert into public.school_assignments(classroom_id, author_id, title, subject, due_date, instructions)
    values (p_class, auth.uid(), trim(p_title), p_subject, p_due, trim(p_instructions)) returning id into v_assignment;
  if p_question is not null then
    insert into public.school_quizzes values (v_assignment, trim(p_question), p_options);
    insert into school_private.quiz_answers values (v_assignment, p_answer);
  end if;
  return v_assignment;
end $$;

create function public.submit_school_assignment(p_assignment uuid, p_option smallint default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_expected smallint; v_correct boolean;
begin
  if not exists (
    select 1 from public.school_assignments a join public.classroom_members m on m.classroom_id = a.classroom_id
    where a.id = p_assignment and m.profile_id = auth.uid() and m.role = 'student'
  ) then raise exception 'Assignment access denied' using errcode = '42501';
  end if;
  select correct_option into v_expected from school_private.quiz_answers where assignment_id = p_assignment;
  if (v_expected is null and p_option is not null) or
     (v_expected is not null and (p_option is null or p_option not between 0 and 2))
  then raise exception 'Invalid submission' using errcode = '22023';
  end if;
  insert into public.assignment_submissions(assignment_id, student_id, selected_option, correct)
    values(p_assignment, auth.uid(), p_option, p_option = v_expected)
    on conflict (assignment_id, student_id) do nothing;
  select correct into v_correct from public.assignment_submissions where assignment_id = p_assignment and student_id = auth.uid();
  return v_correct;
end $$;

create function public.record_school_learning(p_grade smallint, p_subject text, p_topic smallint, p_option smallint default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_expected smallint; v_correct boolean;
begin
  if school_private.my_role() is distinct from 'student' then
    raise exception 'Student access required' using errcode = '42501';
  end if;
  select correct_option into v_expected from school_private.curriculum_answers
    where grade = p_grade and subject = p_subject and topic = p_topic;
  if v_expected is null or (p_option is not null and p_option not between 0 and 2) then
    raise exception 'Unknown curriculum item or answer' using errcode = '22023';
  end if;
  v_correct := p_option = v_expected;
  insert into public.lesson_progress(user_id, grade, subject, topic, lesson_read, attempts, mastered)
    values(auth.uid(), p_grade, p_subject, p_topic, p_option is null, (p_option is not null)::integer, coalesce(v_correct, false))
    on conflict (user_id, grade, subject, topic) do update set
      lesson_read = public.lesson_progress.lesson_read or excluded.lesson_read,
      attempts = public.lesson_progress.attempts + excluded.attempts,
      mastered = public.lesson_progress.mastered or excluded.mastered;
  return v_correct;
end $$;

create function public.publish_school_announcement(p_title text, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if coalesce(school_private.my_role() not in ('teacher', 'admin'), true) then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  insert into public.school_announcements(school_id, author_id, title, body)
    values (school_private.my_school(), auth.uid(), trim(p_title), trim(p_body)) returning id into v_id;
  return v_id;
end $$;

create function public.reserve_school_tutor_request()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_reserved integer; v_bucket timestamptz := date_bin(interval '1 hour', statement_timestamp(), '2000-01-01T00:00:00Z'::timestamptz);
begin
  if school_private.my_role() is null then
    raise exception 'School account required' using errcode = '42501';
  end if;
  insert into school_private.tutor_usage(profile_id, bucket, requests) values(auth.uid(), v_bucket, 1)
    on conflict (profile_id, bucket) do update set requests = school_private.tutor_usage.requests + 1
      where school_private.tutor_usage.requests < 10
    returning requests into v_reserved;
  return v_reserved is not null;
end $$;

create function public.school_tutor_usage()
returns table(bucket timestamptz, requests bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  if school_private.my_role() is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query select u.bucket, sum(u.requests)
    from school_private.tutor_usage u join public.school_profiles p on p.id = u.profile_id
    where p.school_id = school_private.my_school() and u.bucket >= now() - interval '7 days'
    group by u.bucket order by u.bucket desc;
end $$;

revoke execute on function public.publish_school_assignment(uuid,text,text,date,text,text,text[],smallint),
 public.submit_school_assignment(uuid,smallint), public.record_school_learning(smallint,text,smallint,smallint),
 public.publish_school_announcement(text,text), public.reserve_school_tutor_request(), public.school_tutor_usage() from public, anon;
grant execute on function public.publish_school_assignment(uuid,text,text,date,text,text,text[],smallint),
 public.submit_school_assignment(uuid,smallint), public.record_school_learning(smallint,text,smallint,smallint),
 public.publish_school_announcement(text,text), public.reserve_school_tutor_request(), public.school_tutor_usage() to authenticated;

-- Grading keys for the original sample curriculum in lib/curriculum.ts.
insert into school_private.curriculum_answers(grade, subject, topic, correct_option) values
  (5, 'Mathematics', 0, 1),
  (5, 'Mathematics', 1, 0),
  (5, 'Science', 0, 1),
  (5, 'Science', 1, 0),
  (5, 'English', 0, 2),
  (5, 'English', 1, 0),
  (5, 'Social Studies', 0, 0),
  (5, 'Social Studies', 1, 2),
  (6, 'Mathematics', 0, 2),
  (6, 'Mathematics', 1, 1),
  (6, 'Science', 0, 1),
  (6, 'Science', 1, 0),
  (6, 'English', 0, 2),
  (6, 'English', 1, 0),
  (6, 'Social Studies', 0, 0),
  (6, 'Social Studies', 1, 2),
  (7, 'Mathematics', 0, 0),
  (7, 'Mathematics', 1, 2),
  (7, 'Science', 0, 1),
  (7, 'Science', 1, 0),
  (7, 'English', 0, 2),
  (7, 'English', 1, 0),
  (7, 'Social Studies', 0, 0),
  (7, 'Social Studies', 1, 2),
  (8, 'Mathematics', 0, 1),
  (8, 'Mathematics', 1, 0),
  (8, 'Science', 0, 1),
  (8, 'Science', 1, 0),
  (8, 'English', 0, 2),
  (8, 'English', 1, 0),
  (8, 'Social Studies', 0, 0),
  (8, 'Social Studies', 1, 2),
  (9, 'Mathematics', 0, 0),
  (9, 'Mathematics', 1, 1),
  (9, 'Science', 0, 0),
  (9, 'Science', 1, 1),
  (9, 'English', 0, 1),
  (9, 'English', 1, 1),
  (9, 'Social Studies', 0, 1),
  (9, 'Social Studies', 1, 0),
  (10, 'Mathematics', 0, 1),
  (10, 'Mathematics', 1, 2),
  (10, 'Science', 0, 0),
  (10, 'Science', 1, 1),
  (10, 'English', 0, 1),
  (10, 'English', 1, 1),
  (10, 'Social Studies', 0, 1),
  (10, 'Social Studies', 1, 0),
  (11, 'Mathematics', 0, 2),
  (11, 'Mathematics', 1, 0),
  (11, 'Science', 0, 0),
  (11, 'Science', 1, 1),
  (11, 'English', 0, 1),
  (11, 'English', 1, 1),
  (11, 'Social Studies', 0, 1),
  (11, 'Social Studies', 1, 0),
  (12, 'Mathematics', 0, 1),
  (12, 'Mathematics', 1, 1),
  (12, 'Science', 0, 0),
  (12, 'Science', 1, 1),
  (12, 'English', 0, 1),
  (12, 'English', 1, 1),
  (12, 'Social Studies', 0, 1),
  (12, 'Social Studies', 1, 0);
