create table public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  grade smallint not null check (grade between 5 and 12),
  subject text not null check (subject in ('Mathematics', 'Science', 'English', 'Social Studies')),
  lesson_read boolean not null default false,
  attempts integer not null default 0 check (attempts >= 0),
  mastered boolean not null default false,
  primary key (user_id, grade, subject)
);

create table public.study_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) between 1 and 100),
  study_date date not null,
  done boolean not null default false
);

create index study_goals_user_date_idx on public.study_goals (user_id, study_date);

alter table public.lesson_progress enable row level security;
alter table public.study_goals enable row level security;

revoke all on public.lesson_progress, public.study_goals from anon;
grant select, insert, update, delete on public.lesson_progress, public.study_goals to authenticated;

create policy "Learners manage their own progress"
on public.lesson_progress for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Learners manage their own study goals"
on public.study_goals for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
