-- Existing assignments, submissions, plans and curriculum progress are retained.
create function school_private.valid_academic_subject(p_stream text, p_subject text)
returns boolean language sql immutable set search_path = '' as $$
select coalesce(p_subject = any(case p_stream
 when 'General' then array['Mathematics','Science','English','Social Studies','Marathi','Hindi']
 when 'Science' then array['Physics','Chemistry','Mathematics','Biology','Computer Science','English','Marathi','Hindi']
 when 'Commerce' then array['Bookkeeping and Accountancy','Economics','Organisation of Commerce and Management','Secretarial Practice','Mathematics and Statistics','English','Marathi','Hindi']
 when 'Arts' then array['History','Geography','Political Science','Psychology','Sociology','Economics','English','Marathi','Hindi']
 end), false)
$$;

create table public.academic_combinations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  board text not null default 'Maharashtra State Board' check (board = 'Maharashtra State Board'),
  academic_year text not null check (case when academic_year ~ '^20[0-9]{2}–[0-9]{2}$'
    then ((left(academic_year,4)::integer + 1) % 100) = right(academic_year,2)::integer else false end),
  grade smallint not null check (grade between 5 and 12),
  stream text not null check ((grade <= 10 and stream = 'General') or (grade >= 11 and stream in ('Science','Commerce','Arts'))),
  label text not null check (char_length(trim(label)) between 1 and 80),
  subjects text[] not null check (cardinality(subjects) between 2 and 9 and array_ndims(subjects) = 1),
  unique (id, school_id),
  unique (school_id, academic_year, grade, stream, label)
);
create table public.academic_enrollments (
  student_id uuid primary key,
  school_id uuid not null,
  combination_id uuid not null,
  student_role public.school_role generated always as ('student'::public.school_role) stored,
  foreign key (student_id, school_id, student_role) references public.school_profiles(id, school_id, role) on delete cascade,
  foreign key (combination_id, school_id) references public.academic_combinations(id, school_id)
);
create index academic_enrollments_by_combination on public.academic_enrollments(combination_id);
create table public.academic_teaching (
  teacher_id uuid not null,
  school_id uuid not null,
  combination_id uuid not null,
  subject text not null,
  teacher_role public.school_role generated always as ('teacher'::public.school_role) stored,
  primary key (teacher_id, combination_id, subject),
  foreign key (teacher_id, school_id, teacher_role) references public.school_profiles(id, school_id, role) on delete cascade,
  foreign key (combination_id, school_id) references public.academic_combinations(id, school_id)
);
create index academic_teaching_by_combination on public.academic_teaching(combination_id);
create table school_private.academic_answer_keys (
  lesson_id text primary key,
  grade smallint not null check (grade between 5 and 12),
  stream text not null,
  subject text not null,
  correct_option smallint not null check (correct_option between 0 and 2)
);
create table public.academic_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.school_profiles(id) on delete cascade,
  combination_id uuid not null references public.academic_combinations(id),
  lesson_id text not null references school_private.academic_answer_keys(lesson_id),
  correct boolean not null,
  created_at timestamptz not null default now()
);
create index academic_attempts_by_student on public.academic_attempts(student_id, created_at desc);

alter table public.school_assignments add column combination_id uuid references public.academic_combinations(id);
alter table public.school_assignments drop constraint school_assignments_subject_check;
alter table public.school_assignments add constraint legacy_assignment_subject check (
  combination_id is not null or subject in ('Mathematics','Science','English','Social Studies'));
alter table public.study_goals add column combination_id uuid references public.academic_combinations(id);
alter table public.study_goals add column subject text;
alter table public.study_goals add constraint study_goal_academic_pair check ((combination_id is null) = (subject is null));

create function school_private.check_academic_combination() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(new.subjects) <> (select count(distinct item) from unnest(new.subjects) item)
    or exists(select 1 from unnest(new.subjects) item where not school_private.valid_academic_subject(new.stream,item)) then
    raise exception 'Invalid or duplicate combination subject' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and (new.school_id,new.board,new.academic_year,new.grade,new.stream) is distinct from
    (old.school_id,old.board,old.academic_year,old.grade,old.stream) then
    raise exception 'Create a new offering to change its academic scope' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and (exists(select 1 from public.academic_teaching t where t.combination_id=new.id and not (t.subject=any(new.subjects)))
    or exists(select 1 from public.school_assignments a where a.combination_id=new.id and not (a.subject=any(new.subjects)))) then
    raise exception 'Remove teaching links or create a new offering for a changed subject list' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger check_academic_combination before insert or update on public.academic_combinations
for each row execute function school_private.check_academic_combination();

create function school_private.grade_member(p_profile uuid, p_grade smallint, p_role public.school_role)
returns boolean language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.classroom_members m join public.classrooms c on c.id=m.classroom_id
 where m.profile_id=p_profile and m.role=p_role and c.grade=p_grade)
$$;
create function school_private.can_enroll(p_combination uuid)
returns boolean language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.academic_combinations c where c.id=p_combination and c.school_id=school_private.my_school()
  and school_private.my_role()='student' and school_private.grade_member(auth.uid(),c.grade,'student'))
$$;
create function school_private.academic_teaches(p_combination uuid, p_subject text)
returns boolean language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.academic_teaching t join public.academic_combinations c on c.id=t.combination_id
 where t.teacher_id=auth.uid() and t.combination_id=p_combination and (p_subject is null or t.subject=p_subject) and t.subject=any(c.subjects)
 and school_private.grade_member(t.teacher_id,c.grade,'teacher'))
$$;
create function school_private.academic_enrolled(p_combination uuid, p_subject text)
returns boolean language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.academic_enrollments e join public.academic_combinations c on c.id=e.combination_id
 where e.student_id=auth.uid() and e.combination_id=p_combination and (p_subject is null or p_subject=any(c.subjects))
 and school_private.grade_member(e.student_id,c.grade,'student'))
$$;
create function school_private.can_read_academic_attempt(p_student uuid, p_combination uuid, p_lesson text)
returns boolean language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.academic_combinations c join school_private.academic_answer_keys k on k.lesson_id=p_lesson
 where c.id=p_combination and (school_private.is_school_admin(c.school_id) or p_student=auth.uid()
   or exists(select 1 from public.parent_students l where l.parent_id=auth.uid() and l.student_id=p_student)
   or (school_private.academic_teaches(c.id,k.subject) and school_private.can_read_student(p_student,c.grade))))
$$;
create function school_private.check_academic_teaching() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.academic_combinations c where c.id=new.combination_id and c.school_id=new.school_id
    and new.subject=any(c.subjects) and school_private.grade_member(new.teacher_id,c.grade,'teacher')) then
    raise exception 'Teacher needs a classroom at this grade and a subject in the combination' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger check_academic_teaching before insert on public.academic_teaching
for each row execute function school_private.check_academic_teaching();

alter table public.academic_combinations enable row level security;
alter table public.academic_enrollments enable row level security;
alter table public.academic_teaching enable row level security;
alter table public.academic_attempts enable row level security;
revoke all on public.academic_combinations, public.academic_enrollments, public.academic_teaching, public.academic_attempts from public, anon, authenticated;
revoke all on school_private.academic_answer_keys from public, anon, authenticated;
grant select on public.academic_combinations, public.academic_enrollments, public.academic_teaching, public.academic_attempts to authenticated;
grant insert, update on public.academic_combinations to authenticated;
grant insert, delete on public.academic_teaching to authenticated;

create policy academic_offerings_visible on public.academic_combinations for select to authenticated using (
  school_private.is_school_admin(school_id) or school_private.can_enroll(id) or school_private.academic_teaches(id,null)
  or exists(select 1 from public.academic_enrollments e where e.combination_id=id and e.student_id<>auth.uid())
);
create policy academic_offerings_add on public.academic_combinations for insert to authenticated with check (school_private.is_school_admin(school_id));
create policy academic_offerings_edit on public.academic_combinations for update to authenticated using (school_private.is_school_admin(school_id)) with check (school_private.is_school_admin(school_id));
create policy academic_enrollments_visible on public.academic_enrollments for select to authenticated using (
  student_id=auth.uid() or school_private.is_school_admin(school_id)
  or exists(select 1 from public.parent_students l where l.parent_id=auth.uid() and l.student_id=academic_enrollments.student_id)
);
create policy academic_teaching_visible on public.academic_teaching for select to authenticated using (teacher_id=auth.uid() or school_private.is_school_admin(school_id));
create policy academic_teaching_add on public.academic_teaching for insert to authenticated with check (school_private.is_school_admin(school_id));
create policy academic_teaching_remove on public.academic_teaching for delete to authenticated using (school_private.is_school_admin(school_id));
create policy academic_attempts_visible on public.academic_attempts for select to authenticated using (
  school_private.can_read_academic_attempt(student_id,combination_id,lesson_id));

create function public.enroll_academic_combination(p_combination uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not school_private.can_enroll(p_combination) then raise exception 'Enrollment access denied' using errcode='42501'; end if;
  insert into public.academic_enrollments(student_id,school_id,combination_id)
    values(auth.uid(),school_private.my_school(),p_combination)
    on conflict(student_id) do update set combination_id=excluded.combination_id;
  return p_combination;
end $$;

create function public.record_academic_attempt(p_combination uuid,p_lesson text,p_option smallint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_key school_private.academic_answer_keys%rowtype;
begin
  select * into v_key from school_private.academic_answer_keys where lesson_id=p_lesson;
  if not found or p_option is null or p_option not between 0 and 2 then
    raise exception 'Invalid lesson or answer' using errcode='22023';
  end if;
  if not school_private.academic_enrolled(p_combination,v_key.subject)
    or not exists(select 1 from public.academic_combinations c where c.id=p_combination and c.grade=v_key.grade and c.stream=v_key.stream) then
    raise exception 'Lesson outside enrollment' using errcode='42501';
  end if;
  insert into public.academic_attempts(student_id,combination_id,lesson_id,correct)
    values(auth.uid(),p_combination,p_lesson,p_option=v_key.correct_option);
  return p_option=v_key.correct_option;
end $$;

create function school_private.student_assignment_scope(p_student uuid,p_grade smallint,p_combination uuid,p_subject text)
returns boolean language sql stable security definer set search_path = '' as $$
select coalesce((
  select (p_combination is null or e.combination_id=p_combination) and c.grade=p_grade and p_subject=any(c.subjects)
  from public.academic_enrollments e join public.academic_combinations c on c.id=e.combination_id where e.student_id=p_student
), p_combination is null)
$$;

create or replace function school_private.can_read_assignment(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.school_assignments a join public.classrooms c on c.id=a.classroom_id
 where a.id=p_assignment and school_private.can_read_class(c.id) and (
  school_private.is_school_admin(c.school_id)
  or (school_private.teaches(c.id) and (a.combination_id is null or school_private.academic_teaches(a.combination_id,a.subject)))
  or (school_private.my_role()='student' and school_private.student_assignment_scope(auth.uid(),c.grade,a.combination_id,a.subject))
  or exists(select 1 from public.parent_students l join public.classroom_members m on m.profile_id=l.student_id and m.classroom_id=c.id
    where l.parent_id=auth.uid() and school_private.student_assignment_scope(l.student_id,c.grade,a.combination_id,a.subject))
 ))
$$;
drop policy assignment_visible on public.school_assignments;
create policy assignment_visible on public.school_assignments for select to authenticated using (school_private.can_read_assignment(id));

create or replace function school_private.can_read_submission(p_assignment uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.school_assignments a join public.classrooms c on c.id=a.classroom_id where a.id=p_assignment and (
  p_student=auth.uid() or school_private.is_school_admin(c.school_id)
  or (school_private.teaches(c.id) and (a.combination_id is null or school_private.academic_teaches(a.combination_id,a.subject)))
  or exists(select 1 from public.parent_students l where l.student_id=p_student and l.parent_id=auth.uid())
))
$$;

create function public.publish_scoped_assignment(p_class uuid,p_combination uuid,p_title text,p_subject text,p_due date,
 p_instructions text,p_question text default null,p_options text[] default null,p_answer smallint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_class public.classrooms%rowtype; v_id uuid;
begin
  select * into v_class from public.classrooms where id=p_class;
  if p_combination is null or not exists(select 1 from public.academic_combinations c
    where c.id=p_combination and c.school_id=v_class.school_id and c.grade=v_class.grade and p_subject=any(c.subjects))
    or not (school_private.is_school_admin(v_class.school_id) or
      (school_private.teaches(p_class) and school_private.academic_teaches(p_combination,p_subject))) then
    raise exception 'Assignment scope denied' using errcode='42501';
  end if;
  if p_question is not null and (coalesce(cardinality(p_options),0)<>3 or p_answer is null or p_answer not between 0 and 2
    or exists(select 1 from unnest(p_options) item where item is null or char_length(trim(item)) not between 1 and 120)
    or (select count(distinct lower(trim(item))) from unnest(p_options) item)<>3) then
    raise exception 'Invalid quiz options' using errcode='22023';
  end if;
  insert into public.school_assignments(classroom_id,author_id,title,subject,due_date,instructions,combination_id)
    values(p_class,auth.uid(),trim(p_title),p_subject,p_due,trim(p_instructions),p_combination) returning id into v_id;
  if p_question is not null then
    insert into public.school_quizzes values(v_id,trim(p_question),p_options);
    insert into school_private.quiz_answers values(v_id,p_answer);
  end if;
  return v_id;
end $$;

create or replace function public.submit_school_assignment(p_assignment uuid,p_option smallint default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_expected smallint; v_correct boolean;
begin
  if not exists(select 1 from public.school_assignments a join public.classroom_members m on m.classroom_id=a.classroom_id
    where a.id=p_assignment and m.profile_id=auth.uid() and m.role='student'
    and school_private.student_assignment_scope(auth.uid(),(select grade from public.classrooms where id=a.classroom_id),a.combination_id,a.subject)) then
    raise exception 'Assignment access denied' using errcode='42501';
  end if;
  select correct_option into v_expected from school_private.quiz_answers where assignment_id=p_assignment;
  if (v_expected is null and p_option is not null) or (v_expected is not null and (p_option is null or p_option not between 0 and 2)) then
    raise exception 'Invalid submission' using errcode='22023';
  end if;
  insert into public.assignment_submissions(assignment_id,student_id,selected_option,correct)
    values(p_assignment,auth.uid(),p_option,p_option=v_expected) on conflict(assignment_id,student_id) do nothing;
  select correct into v_correct from public.assignment_submissions where assignment_id=p_assignment and student_id=auth.uid();
  return v_correct;
end $$;

drop policy study_goal_insert on public.study_goals;
create policy study_goal_insert on public.study_goals for insert to authenticated with check (
  user_id=auth.uid() and school_private.my_role()='student'
  and (combination_id is null or school_private.academic_enrolled(combination_id,subject)));
drop policy study_goal_update on public.study_goals;
create policy study_goal_update on public.study_goals for update to authenticated using (user_id=auth.uid())
  with check (user_id=auth.uid() and school_private.my_role()='student'
  and (combination_id is null or school_private.academic_enrolled(combination_id,subject)));

create function public.can_use_academic_tutor(p_grade smallint,p_stream text,p_subject text) returns boolean
language sql stable security definer set search_path = '' as $$
select exists(select 1 from public.academic_combinations c where c.school_id=school_private.my_school()
 and c.grade=p_grade and c.stream=p_stream and p_subject=any(c.subjects)
 and (school_private.academic_enrolled(c.id,p_subject) or school_private.academic_teaches(c.id,p_subject)
   or school_private.is_school_admin(c.school_id)))
$$;

revoke execute on all functions in schema school_private from public, anon;
grant execute on all functions in schema school_private to authenticated;
revoke execute on function public.enroll_academic_combination(uuid),public.record_academic_attempt(uuid,text,smallint),
 public.publish_scoped_assignment(uuid,uuid,text,text,date,text,text,text[],smallint),public.can_use_academic_tutor(smallint,text,text) from public, anon;
grant execute on function public.enroll_academic_combination(uuid),public.record_academic_attempt(uuid,text,smallint),
 public.publish_scoped_assignment(uuid,uuid,text,text,date,text,text,text[],smallint),public.can_use_academic_tutor(smallint,text,text) to authenticated;

-- Answer keys for the original sample lessons in lib/academic.ts.
insert into school_private.academic_answer_keys values
  ('5:General:Mathematics:0',5,'General','Mathematics',1),
  ('5:General:Mathematics:1',5,'General','Mathematics',0),
  ('5:General:Science:0',5,'General','Science',0),
  ('5:General:Science:1',5,'General','Science',1),
  ('5:General:English:0',5,'General','English',1),
  ('5:General:English:1',5,'General','English',1),
  ('5:General:Social Studies:0',5,'General','Social Studies',2),
  ('5:General:Social Studies:1',5,'General','Social Studies',1),
  ('5:General:Marathi:0',5,'General','Marathi',0),
  ('5:General:Marathi:1',5,'General','Marathi',1),
  ('5:General:Hindi:0',5,'General','Hindi',1),
  ('5:General:Hindi:1',5,'General','Hindi',1),
  ('6:General:Mathematics:0',6,'General','Mathematics',2),
  ('6:General:Mathematics:1',6,'General','Mathematics',1),
  ('6:General:Science:0',6,'General','Science',0),
  ('6:General:Science:1',6,'General','Science',1),
  ('6:General:English:0',6,'General','English',0),
  ('6:General:English:1',6,'General','English',1),
  ('6:General:Social Studies:0',6,'General','Social Studies',1),
  ('6:General:Social Studies:1',6,'General','Social Studies',1),
  ('6:General:Marathi:0',6,'General','Marathi',0),
  ('6:General:Marathi:1',6,'General','Marathi',1),
  ('6:General:Hindi:0',6,'General','Hindi',1),
  ('6:General:Hindi:1',6,'General','Hindi',1),
  ('7:General:Mathematics:0',7,'General','Mathematics',0),
  ('7:General:Mathematics:1',7,'General','Mathematics',2),
  ('7:General:Science:0',7,'General','Science',0),
  ('7:General:Science:1',7,'General','Science',1),
  ('7:General:English:0',7,'General','English',2),
  ('7:General:English:1',7,'General','English',1),
  ('7:General:Social Studies:0',7,'General','Social Studies',0),
  ('7:General:Social Studies:1',7,'General','Social Studies',1),
  ('7:General:Marathi:0',7,'General','Marathi',0),
  ('7:General:Marathi:1',7,'General','Marathi',1),
  ('7:General:Hindi:0',7,'General','Hindi',1),
  ('7:General:Hindi:1',7,'General','Hindi',1),
  ('8:General:Mathematics:0',8,'General','Mathematics',1),
  ('8:General:Mathematics:1',8,'General','Mathematics',0),
  ('8:General:Science:0',8,'General','Science',1),
  ('8:General:Science:1',8,'General','Science',1),
  ('8:General:English:0',8,'General','English',0),
  ('8:General:English:1',8,'General','English',1),
  ('8:General:Social Studies:0',8,'General','Social Studies',1),
  ('8:General:Social Studies:1',8,'General','Social Studies',1),
  ('8:General:Marathi:0',8,'General','Marathi',0),
  ('8:General:Marathi:1',8,'General','Marathi',1),
  ('8:General:Hindi:0',8,'General','Hindi',1),
  ('8:General:Hindi:1',8,'General','Hindi',1),
  ('9:General:Mathematics:0',9,'General','Mathematics',0),
  ('9:General:Mathematics:1',9,'General','Mathematics',1),
  ('9:General:Science:0',9,'General','Science',0),
  ('9:General:Science:1',9,'General','Science',1),
  ('9:General:English:0',9,'General','English',1),
  ('9:General:English:1',9,'General','English',1),
  ('9:General:Social Studies:0',9,'General','Social Studies',2),
  ('9:General:Social Studies:1',9,'General','Social Studies',1),
  ('9:General:Marathi:0',9,'General','Marathi',0),
  ('9:General:Marathi:1',9,'General','Marathi',1),
  ('9:General:Hindi:0',9,'General','Hindi',1),
  ('9:General:Hindi:1',9,'General','Hindi',1),
  ('10:General:Mathematics:0',10,'General','Mathematics',1),
  ('10:General:Mathematics:1',10,'General','Mathematics',2),
  ('10:General:Science:0',10,'General','Science',0),
  ('10:General:Science:1',10,'General','Science',1),
  ('10:General:English:0',10,'General','English',1),
  ('10:General:English:1',10,'General','English',1),
  ('10:General:Social Studies:0',10,'General','Social Studies',0),
  ('10:General:Social Studies:1',10,'General','Social Studies',1),
  ('10:General:Marathi:0',10,'General','Marathi',0),
  ('10:General:Marathi:1',10,'General','Marathi',1),
  ('10:General:Hindi:0',10,'General','Hindi',1),
  ('10:General:Hindi:1',10,'General','Hindi',1),
  ('11:Science:Physics:0',11,'Science','Physics',0),
  ('11:Science:Physics:1',11,'Science','Physics',1),
  ('11:Science:Chemistry:0',11,'Science','Chemistry',1),
  ('11:Science:Chemistry:1',11,'Science','Chemistry',1),
  ('11:Science:Mathematics:0',11,'Science','Mathematics',2),
  ('11:Science:Mathematics:1',11,'Science','Mathematics',0),
  ('11:Science:Biology:0',11,'Science','Biology',2),
  ('11:Science:Biology:1',11,'Science','Biology',1),
  ('11:Science:Computer Science:0',11,'Science','Computer Science',1),
  ('11:Science:Computer Science:1',11,'Science','Computer Science',1),
  ('11:Science:English:0',11,'Science','English',1),
  ('11:Science:English:1',11,'Science','English',1),
  ('11:Science:Marathi:0',11,'Science','Marathi',0),
  ('11:Science:Marathi:1',11,'Science','Marathi',1),
  ('11:Science:Hindi:0',11,'Science','Hindi',1),
  ('11:Science:Hindi:1',11,'Science','Hindi',1),
  ('11:Commerce:Bookkeeping and Accountancy:0',11,'Commerce','Bookkeeping and Accountancy',0),
  ('11:Commerce:Bookkeeping and Accountancy:1',11,'Commerce','Bookkeeping and Accountancy',1),
  ('11:Commerce:Economics:0',11,'Commerce','Economics',1),
  ('11:Commerce:Economics:1',11,'Commerce','Economics',1),
  ('11:Commerce:Organisation of Commerce and Management:0',11,'Commerce','Organisation of Commerce and Management',2),
  ('11:Commerce:Organisation of Commerce and Management:1',11,'Commerce','Organisation of Commerce and Management',1),
  ('11:Commerce:Secretarial Practice:0',11,'Commerce','Secretarial Practice',0),
  ('11:Commerce:Secretarial Practice:1',11,'Commerce','Secretarial Practice',1),
  ('11:Commerce:Mathematics and Statistics:0',11,'Commerce','Mathematics and Statistics',2),
  ('11:Commerce:Mathematics and Statistics:1',11,'Commerce','Mathematics and Statistics',1),
  ('11:Commerce:English:0',11,'Commerce','English',1),
  ('11:Commerce:English:1',11,'Commerce','English',1),
  ('11:Commerce:Marathi:0',11,'Commerce','Marathi',0),
  ('11:Commerce:Marathi:1',11,'Commerce','Marathi',1),
  ('11:Commerce:Hindi:0',11,'Commerce','Hindi',1),
  ('11:Commerce:Hindi:1',11,'Commerce','Hindi',1),
  ('11:Arts:History:0',11,'Arts','History',0),
  ('11:Arts:History:1',11,'Arts','History',1),
  ('11:Arts:Geography:0',11,'Arts','Geography',1),
  ('11:Arts:Geography:1',11,'Arts','Geography',1),
  ('11:Arts:Political Science:0',11,'Arts','Political Science',2),
  ('11:Arts:Political Science:1',11,'Arts','Political Science',1),
  ('11:Arts:Psychology:0',11,'Arts','Psychology',0),
  ('11:Arts:Psychology:1',11,'Arts','Psychology',1),
  ('11:Arts:Sociology:0',11,'Arts','Sociology',1),
  ('11:Arts:Sociology:1',11,'Arts','Sociology',1),
  ('11:Arts:Economics:0',11,'Arts','Economics',1),
  ('11:Arts:Economics:1',11,'Arts','Economics',1),
  ('11:Arts:English:0',11,'Arts','English',1),
  ('11:Arts:English:1',11,'Arts','English',1),
  ('11:Arts:Marathi:0',11,'Arts','Marathi',0),
  ('11:Arts:Marathi:1',11,'Arts','Marathi',1),
  ('11:Arts:Hindi:0',11,'Arts','Hindi',1),
  ('11:Arts:Hindi:1',11,'Arts','Hindi',1),
  ('12:Science:Physics:0',12,'Science','Physics',0),
  ('12:Science:Physics:1',12,'Science','Physics',1),
  ('12:Science:Chemistry:0',12,'Science','Chemistry',1),
  ('12:Science:Chemistry:1',12,'Science','Chemistry',1),
  ('12:Science:Mathematics:0',12,'Science','Mathematics',1),
  ('12:Science:Mathematics:1',12,'Science','Mathematics',1),
  ('12:Science:Biology:0',12,'Science','Biology',2),
  ('12:Science:Biology:1',12,'Science','Biology',1),
  ('12:Science:Computer Science:0',12,'Science','Computer Science',1),
  ('12:Science:Computer Science:1',12,'Science','Computer Science',1),
  ('12:Science:English:0',12,'Science','English',1),
  ('12:Science:English:1',12,'Science','English',1),
  ('12:Science:Marathi:0',12,'Science','Marathi',0),
  ('12:Science:Marathi:1',12,'Science','Marathi',1),
  ('12:Science:Hindi:0',12,'Science','Hindi',1),
  ('12:Science:Hindi:1',12,'Science','Hindi',1),
  ('12:Commerce:Bookkeeping and Accountancy:0',12,'Commerce','Bookkeeping and Accountancy',0),
  ('12:Commerce:Bookkeeping and Accountancy:1',12,'Commerce','Bookkeeping and Accountancy',1),
  ('12:Commerce:Economics:0',12,'Commerce','Economics',0),
  ('12:Commerce:Economics:1',12,'Commerce','Economics',1),
  ('12:Commerce:Organisation of Commerce and Management:0',12,'Commerce','Organisation of Commerce and Management',2),
  ('12:Commerce:Organisation of Commerce and Management:1',12,'Commerce','Organisation of Commerce and Management',1),
  ('12:Commerce:Secretarial Practice:0',12,'Commerce','Secretarial Practice',0),
  ('12:Commerce:Secretarial Practice:1',12,'Commerce','Secretarial Practice',1),
  ('12:Commerce:Mathematics and Statistics:0',12,'Commerce','Mathematics and Statistics',2),
  ('12:Commerce:Mathematics and Statistics:1',12,'Commerce','Mathematics and Statistics',1),
  ('12:Commerce:English:0',12,'Commerce','English',1),
  ('12:Commerce:English:1',12,'Commerce','English',1),
  ('12:Commerce:Marathi:0',12,'Commerce','Marathi',0),
  ('12:Commerce:Marathi:1',12,'Commerce','Marathi',1),
  ('12:Commerce:Hindi:0',12,'Commerce','Hindi',1),
  ('12:Commerce:Hindi:1',12,'Commerce','Hindi',1),
  ('12:Arts:History:0',12,'Arts','History',0),
  ('12:Arts:History:1',12,'Arts','History',1),
  ('12:Arts:Geography:0',12,'Arts','Geography',1),
  ('12:Arts:Geography:1',12,'Arts','Geography',1),
  ('12:Arts:Political Science:0',12,'Arts','Political Science',2),
  ('12:Arts:Political Science:1',12,'Arts','Political Science',1),
  ('12:Arts:Psychology:0',12,'Arts','Psychology',1),
  ('12:Arts:Psychology:1',12,'Arts','Psychology',1),
  ('12:Arts:Sociology:0',12,'Arts','Sociology',1),
  ('12:Arts:Sociology:1',12,'Arts','Sociology',1),
  ('12:Arts:Economics:0',12,'Arts','Economics',0),
  ('12:Arts:Economics:1',12,'Arts','Economics',1),
  ('12:Arts:English:0',12,'Arts','English',1),
  ('12:Arts:English:1',12,'Arts','English',1),
  ('12:Arts:Marathi:0',12,'Arts','Marathi',0),
  ('12:Arts:Marathi:1',12,'Arts','Marathi',1),
  ('12:Arts:Hindi:0',12,'Arts','Hindi',1),
  ('12:Arts:Hindi:1',12,'Arts','Hindi',1);

create table public.academic_bookmarks (
  student_id uuid not null default auth.uid() references public.school_profiles(id) on delete cascade,
  combination_id uuid not null references public.academic_combinations(id),
  lesson_id text not null references school_private.academic_answer_keys(lesson_id),
  primary key(student_id, combination_id, lesson_id)
);
create table public.academic_mocks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.school_profiles(id) on delete cascade,
  combination_id uuid not null references public.academic_combinations(id),
  score integer not null,
  total integer not null check (total between 2 and 9 and score between 0 and total),
  created_at timestamptz not null default now()
);
create index academic_mocks_by_student on public.academic_mocks(student_id, created_at desc);
alter table public.academic_bookmarks enable row level security;
alter table public.academic_mocks enable row level security;
revoke all on public.academic_bookmarks,public.academic_mocks from public,anon,authenticated;
grant select on public.academic_bookmarks,public.academic_mocks to authenticated;
create policy academic_bookmarks_visible on public.academic_bookmarks for select to authenticated using (student_id=auth.uid());
create policy academic_mocks_visible on public.academic_mocks for select to authenticated using (
  student_id=auth.uid()
  or exists(select 1 from public.parent_students l where l.parent_id=auth.uid() and l.student_id=academic_mocks.student_id));

create function public.set_academic_bookmark(p_combination uuid,p_lesson text,p_saved boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not p_saved then
    delete from public.academic_bookmarks where student_id=auth.uid() and combination_id=p_combination and lesson_id=p_lesson;
  elsif exists(select 1 from public.academic_combinations c join school_private.academic_answer_keys k
    on k.grade=c.grade and k.stream=c.stream and k.subject=any(c.subjects)
    where c.id=p_combination and k.lesson_id=p_lesson and school_private.academic_enrolled(c.id,k.subject)) then
    insert into public.academic_bookmarks(student_id,combination_id,lesson_id)
      values(auth.uid(),p_combination,p_lesson) on conflict do nothing;
  else raise exception 'Bookmark outside enrollment' using errcode='42501';
  end if;
end $$;

create function public.record_academic_mock(p_combination uuid,p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_grade smallint; v_stream text; v_subjects text[]; v_total integer; v_score integer;
begin
  if not school_private.academic_enrolled(p_combination,null) then
    raise exception 'Mock outside enrollment' using errcode='42501';
  end if;
  select grade,stream,subjects into v_grade,v_stream,v_subjects from public.academic_combinations where id=p_combination;
  if v_grade not in (10,12) or jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'No board mock for this selection' using errcode='22023';
  end if;
  select count(*), count(*) filter(where p_answers->k.lesson_id=to_jsonb(k.correct_option)) into v_total,v_score
    from school_private.academic_answer_keys k where k.grade=v_grade and k.stream=v_stream and k.subject=any(v_subjects)
      and k.lesson_id like '%:0' and p_answers->k.lesson_id in ('0'::jsonb,'1'::jsonb,'2'::jsonb);
  if v_total<>cardinality(v_subjects) or (select count(*) from jsonb_object_keys(p_answers))<>v_total then
    raise exception 'Answer every mock question using the selected combination' using errcode='22023';
  end if;
  insert into public.academic_mocks(student_id,combination_id,score,total) values(auth.uid(),p_combination,v_score,v_total);
  return jsonb_build_object('score',v_score,'total',v_total);
end $$;
revoke execute on function public.set_academic_bookmark(uuid,text,boolean),public.record_academic_mock(uuid,jsonb) from public,anon;
grant execute on function public.set_academic_bookmark(uuid,text,boolean),public.record_academic_mock(uuid,jsonb) to authenticated;

revoke execute on function school_private.student_assignment_scope(uuid,smallint,uuid,text),school_private.grade_member(uuid,smallint,public.school_role) from authenticated;
