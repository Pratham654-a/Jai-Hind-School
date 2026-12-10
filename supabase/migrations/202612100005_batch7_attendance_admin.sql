-- Batch 7: Attendance, Leave, Digital Identity, Family Contacts, PTM Scheduler, Student Feedback & School Administration
-- Additive migration preserving all Batches 1–4 tables, constraints, and data.

-- ---------------------------------------------------------------------------
-- 1. School settings & tamper-evident administration audit log
-- ---------------------------------------------------------------------------
create table public.school_settings (
  school_id uuid primary key references public.schools(id) on delete cascade,
  attendance_threshold smallint not null default 75 check (attendance_threshold between 50 and 95),
  warning_threshold smallint not null default 80 check (warning_threshold between 55 and 98 and warning_threshold >= attendance_threshold),
  updated_at timestamptz not null default now()
);

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  actor_id uuid references public.school_profiles(id) on delete set null,
  action text not null check (char_length(trim(action)) between 1 and 80),
  target_type text not null check (char_length(trim(target_type)) between 1 and 60),
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_logs_by_school on public.admin_audit_logs(school_id, created_at desc);

create function school_private.write_audit_log(
  p_school uuid,
  p_action text,
  p_target_type text,
  p_target_id text default null,
  p_details jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admin_audit_logs(school_id, actor_id, action, target_type, target_id, details)
  values (p_school, auth.uid(), trim(p_action), trim(p_target_type), p_target_id, coalesce(p_details, '{}'::jsonb));
end $$;

create function public.update_school_attendance_settings(p_min smallint, p_warn smallint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_school uuid := school_private.my_school();
begin
  if not school_private.is_school_admin(v_school) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_min is null or p_warn is null or p_min < 50 or p_min > 95 or p_warn < p_min or p_warn > 98 then
    raise exception 'Invalid attendance threshold values' using errcode = '22023';
  end if;
  insert into public.school_settings(school_id, attendance_threshold, warning_threshold, updated_at)
  values (v_school, p_min, p_warn, now())
  on conflict (school_id) do update set
    attendance_threshold = excluded.attendance_threshold,
    warning_threshold = excluded.warning_threshold,
    updated_at = now();
  perform school_private.write_audit_log(
    v_school, 'update_attendance_thresholds', 'school_settings', v_school::text,
    jsonb_build_object('attendance_threshold', p_min, 'warning_threshold', p_warn)
  );
end $$;

-- ---------------------------------------------------------------------------
-- 2. Classroom division & enrollment metadata (non-breaking companion table)
-- ---------------------------------------------------------------------------
create table public.classroom_details (
  classroom_id uuid primary key,
  school_id uuid not null,
  division text not null default 'A' check (char_length(trim(division)) between 1 and 20),
  academic_year text not null default '2026–27' check (case when academic_year ~ '^20[0-9]{2}–[0-9]{2}$'
    then ((left(academic_year,4)::integer + 1) % 100) = right(academic_year,2)::integer else false end),
  capacity smallint not null default 40 check (capacity between 1 and 200),
  class_teacher_id uuid references public.school_profiles(id) on delete set null,
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete cascade
);

create function public.upsert_classroom_details(
  p_classroom uuid,
  p_division text,
  p_academic_year text default '2026–27',
  p_capacity smallint default 40,
  p_class_teacher uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_school uuid;
begin
  select school_id into v_school from public.classrooms where id = p_classroom;
  if not found or not school_private.is_school_admin(v_school) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_division is null or char_length(trim(p_division)) not between 1 and 20 or p_capacity is null or p_capacity not between 1 and 200 then
    raise exception 'Invalid classroom details' using errcode = '22023';
  end if;
  if p_class_teacher is not null and not exists (
    select 1 from public.school_profiles where id = p_class_teacher and school_id = v_school and role = 'teacher'
  ) then
    raise exception 'Class teacher must belong to this school' using errcode = '22023';
  end if;
  insert into public.classroom_details(classroom_id, school_id, division, academic_year, capacity, class_teacher_id)
  values (p_classroom, v_school, trim(p_division), p_academic_year, p_capacity, p_class_teacher)
  on conflict (classroom_id) do update set
    division = excluded.division,
    academic_year = excluded.academic_year,
    capacity = excluded.capacity,
    class_teacher_id = excluded.class_teacher_id;
  perform school_private.write_audit_log(
    v_school, 'upsert_classroom_details', 'classroom', p_classroom::text,
    jsonb_build_object('division', trim(p_division), 'capacity', p_capacity)
  );
end $$;

-- ---------------------------------------------------------------------------
-- 3. Smart attendance (daily & period/subject-wise), audit history & alerts
-- ---------------------------------------------------------------------------
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  classroom_id uuid not null,
  student_id uuid not null,
  attendance_date date not null,
  scope_type text not null default 'daily' check (scope_type in ('daily', 'period')),
  subject text not null default '',
  period_number smallint not null default 0,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  note text not null default '' check (char_length(note) <= 240),
  marked_by uuid references public.school_profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  student_role public.school_role generated always as ('student'::public.school_role) stored,
  check (
    (scope_type = 'daily' and period_number = 0 and subject = '')
    or (scope_type = 'period' and period_number between 1 and 10 and char_length(trim(subject)) between 1 and 80)
  ),
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete cascade,
  foreign key (student_id, school_id, student_role) references public.school_profiles(id, school_id, role) on delete cascade,
  unique (classroom_id, student_id, attendance_date, scope_type, period_number, subject)
);
create index attendance_records_by_student_date on public.attendance_records(student_id, attendance_date desc);
create index attendance_records_by_class_date on public.attendance_records(classroom_id, attendance_date desc);

create table public.attendance_audit_history (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance_records(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  student_id uuid not null references public.school_profiles(id) on delete cascade,
  previous_status text check (previous_status in ('present', 'absent', 'late', 'excused')),
  new_status text not null check (new_status in ('present', 'absent', 'late', 'excused')),
  reason text not null check (char_length(trim(reason)) between 1 and 240),
  changed_by uuid references public.school_profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index attendance_audit_by_attendance on public.attendance_audit_history(attendance_id, changed_at desc);

create table public.attendance_notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.school_profiles(id) on delete cascade,
  attendance_date date not null,
  message text not null check (char_length(trim(message)) between 1 and 300),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index attendance_notifications_by_student on public.attendance_notifications(student_id, created_at desc);

create function public.mark_attendance_bulk(
  p_classroom uuid,
  p_date date,
  p_scope_type text,
  p_subject text,
  p_period smallint,
  p_entries jsonb,
  p_reason text default null
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_subject text := case when p_scope_type = 'period' then trim(coalesce(p_subject, '')) else '' end;
  v_period smallint := case when p_scope_type = 'period' then coalesce(p_period, 0) else 0 end;
  v_entry jsonb;
  v_student uuid;
  v_status text;
  v_note text;
  v_existing public.attendance_records%rowtype;
  v_record_id uuid;
  v_count integer := 0;
begin
  select school_id into v_school from public.classrooms where id = p_classroom;
  if not found or not (school_private.teaches(p_classroom) or school_private.is_school_admin(v_school)) then
    raise exception 'Classroom attendance access denied' using errcode = '42501';
  end if;
  if p_date is null or p_scope_type not in ('daily', 'period')
    or (p_scope_type = 'period' and (v_period not between 1 and 10 or char_length(v_subject) not between 1 and 80))
    or jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) = 0 then
    raise exception 'Invalid attendance request' using errcode = '22023';
  end if;

  for v_entry in select * from jsonb_array_elements(p_entries) loop
    v_student := (v_entry->>'student_id')::uuid;
    v_status := v_entry->>'status';
    v_note := left(trim(coalesce(v_entry->>'note', '')), 240);
    if v_status not in ('present', 'absent', 'late', 'excused') then
      raise exception 'Invalid attendance status' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.classroom_members m
      where m.classroom_id = p_classroom and m.profile_id = v_student and m.role = 'student' and m.school_id = v_school
    ) then
      raise exception 'Student is not enrolled in this classroom' using errcode = '42501';
    end if;

    select * into v_existing from public.attendance_records
    where classroom_id = p_classroom and student_id = v_student and attendance_date = p_date
      and scope_type = p_scope_type and period_number = v_period and subject = v_subject;

    if found then
      if v_existing.status is distinct from v_status then
        if char_length(trim(coalesce(p_reason, v_note))) = 0 then
          raise exception 'Correction reason is required when changing recorded attendance' using errcode = '22023';
        end if;
        update public.attendance_records set
          status = v_status, note = v_note, marked_by = auth.uid(), updated_at = now()
        where id = v_existing.id;
        insert into public.attendance_audit_history(attendance_id, school_id, classroom_id, student_id, previous_status, new_status, reason, changed_by)
        values (v_existing.id, v_school, p_classroom, v_student, v_existing.status, v_status, trim(coalesce(nullif(trim(p_reason), ''), v_note)), auth.uid());
        perform school_private.write_audit_log(
          v_school, 'correct_attendance', 'attendance_record', v_existing.id::text,
          jsonb_build_object('previous_status', v_existing.status, 'new_status', v_status, 'date', p_date)
        );
      else
        update public.attendance_records set note = v_note, marked_by = auth.uid(), updated_at = now() where id = v_existing.id;
      end if;
      v_record_id := v_existing.id;
    else
      insert into public.attendance_records(school_id, classroom_id, student_id, attendance_date, scope_type, subject, period_number, status, note, marked_by)
      values (v_school, p_classroom, v_student, p_date, p_scope_type, v_subject, v_period, v_status, v_note, auth.uid())
      returning id into v_record_id;
    end if;

    if v_status = 'absent' and (v_existing.id is null or v_existing.status is distinct from 'absent') then
      insert into public.attendance_notifications(school_id, student_id, attendance_date, message)
      values (
        v_school, v_student, p_date,
        case when p_scope_type = 'period'
          then format('Marked absent on %s for %s (Period %s).', p_date, v_subject, v_period)
          else format('Marked absent on %s (Daily attendance).', p_date)
        end
      );
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create function public.mark_attendance_notification_read(p_notification uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.attendance_notifications set is_read = true
  where id = p_notification and (
    student_id = auth.uid()
    or exists (select 1 from public.parent_students l where l.parent_id = auth.uid() and l.student_id = attendance_notifications.student_id)
  );
  if not found then
    raise exception 'Notification access denied' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Leave management & integration with attendance records
-- ---------------------------------------------------------------------------
create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  classroom_id uuid not null,
  student_id uuid not null,
  submitted_by uuid not null references public.school_profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date and (end_date - start_date) <= 30),
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.school_profiles(id) on delete set null,
  review_note text not null default '' check (char_length(review_note) <= 300),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  student_role public.school_role generated always as ('student'::public.school_role) stored,
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete cascade,
  foreign key (student_id, school_id, student_role) references public.school_profiles(id, school_id, role) on delete cascade
);
create index leave_requests_by_student on public.leave_requests(student_id, created_at desc);
create index leave_requests_by_school_status on public.leave_requests(school_id, status, start_date);

create function public.submit_leave_request(
  p_classroom uuid,
  p_student uuid,
  p_start date,
  p_end date,
  p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_school uuid; v_id uuid;
begin
  select school_id into v_school from public.classrooms where id = p_classroom;
  if not found then
    raise exception 'Unknown classroom' using errcode = '22023';
  end if;
  if not (
    (p_student = auth.uid() and school_private.my_role() = 'student')
    or exists (select 1 from public.parent_students l where l.parent_id = auth.uid() and l.student_id = p_student and l.school_id = v_school)
  ) then
    raise exception 'Leave submission access denied' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.classroom_members m where m.classroom_id = p_classroom and m.profile_id = p_student and m.role = 'student'
  ) then
    raise exception 'Student is not enrolled in this classroom' using errcode = '42501';
  end if;
  if p_start is null or p_end is null or p_end < p_start or (p_end - p_start) > 30 or char_length(trim(coalesce(p_reason, ''))) not between 3 and 500 then
    raise exception 'Invalid leave dates or reason' using errcode = '22023';
  end if;
  insert into public.leave_requests(school_id, classroom_id, student_id, submitted_by, start_date, end_date, reason)
  values (v_school, p_classroom, p_student, auth.uid(), p_start, p_end, trim(p_reason))
  returning id into v_id;
  return v_id;
end $$;

create function public.review_leave_request(
  p_leave uuid,
  p_decision text,
  p_note text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_leave public.leave_requests%rowtype;
  v_day date;
  v_existing public.attendance_records%rowtype;
  v_record_id uuid;
begin
  select * into v_leave from public.leave_requests where id = p_leave;
  if not found or not (school_private.is_school_admin(v_leave.school_id) or school_private.teaches(v_leave.classroom_id)) then
    raise exception 'Leave review access denied' using errcode = '42501';
  end if;
  if v_leave.status <> 'pending' then
    raise exception 'Leave request already reviewed' using errcode = '22023';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid leave decision' using errcode = '22023';
  end if;
  update public.leave_requests set
    status = p_decision,
    reviewed_by = auth.uid(),
    review_note = left(trim(coalesce(p_note, '')), 300),
    reviewed_at = now()
  where id = p_leave;

  if p_decision = 'approved' then
    for v_day in select generate_series(v_leave.start_date, v_leave.end_date, interval '1 day')::date loop
      select * into v_existing from public.attendance_records
      where classroom_id = v_leave.classroom_id and student_id = v_leave.student_id
        and attendance_date = v_day and scope_type = 'daily' and period_number = 0 and subject = '';
      if found then
        if v_existing.status is distinct from 'excused' then
          update public.attendance_records set status = 'excused', note = 'Approved leave', marked_by = auth.uid(), updated_at = now()
          where id = v_existing.id;
          insert into public.attendance_audit_history(attendance_id, school_id, classroom_id, student_id, previous_status, new_status, reason, changed_by)
          values (v_existing.id, v_leave.school_id, v_leave.classroom_id, v_leave.student_id, v_existing.status, 'excused', 'Approved leave request', auth.uid());
        end if;
      else
        insert into public.attendance_records(school_id, classroom_id, student_id, attendance_date, scope_type, subject, period_number, status, note, marked_by)
        values (v_leave.school_id, v_leave.classroom_id, v_leave.student_id, v_day, 'daily', '', 0, 'excused', 'Approved leave', auth.uid())
        returning id into v_record_id;
      end if;
    end loop;
  end if;

  perform school_private.write_audit_log(
    v_leave.school_id, 'review_leave_request', 'leave_request', p_leave::text,
    jsonb_build_object('decision', p_decision, 'student_id', v_leave.student_id)
  );
end $$;

-- ---------------------------------------------------------------------------
-- 5. Digital student identity (opaque QR verification, zero PII exposure)
-- ---------------------------------------------------------------------------
create table public.student_identities (
  student_id uuid primary key,
  school_id uuid not null,
  classroom_id uuid,
  division text not null default 'A' check (char_length(trim(division)) between 1 and 20),
  stream text not null default 'General' check (stream in ('General', 'Science', 'Commerce', 'Arts')),
  roll_number text not null check (char_length(trim(roll_number)) between 1 and 24),
  academic_year text not null default '2026–27',
  opaque_token text not null unique check (char_length(opaque_token) between 16 and 64),
  active boolean not null default true,
  issued_at timestamptz not null default now(),
  student_role public.school_role generated always as ('student'::public.school_role) stored,
  foreign key (student_id, school_id, student_role) references public.school_profiles(id, school_id, role) on delete cascade,
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete set null
);
create index student_identities_by_school on public.student_identities(school_id);

create function public.upsert_student_identity(
  p_student uuid,
  p_classroom uuid,
  p_division text,
  p_stream text,
  p_roll text,
  p_academic_year text default '2026–27',
  p_rotate_token boolean default false
) returns text language plpgsql security definer set search_path = '' as $$
declare v_school uuid; v_token text;
begin
  select school_id into v_school from public.school_profiles where id = p_student and role = 'student';
  if not found or not school_private.is_school_admin(v_school) then
    raise exception 'Administrator access required for student identity' using errcode = '42501';
  end if;
  if p_classroom is not null and not exists (select 1 from public.classrooms where id = p_classroom and school_id = v_school) then
    raise exception 'Classroom belongs to another school' using errcode = '42501';
  end if;
  if p_stream not in ('General', 'Science', 'Commerce', 'Arts') or char_length(trim(coalesce(p_division, ''))) not between 1 and 20
    or char_length(trim(coalesce(p_roll, ''))) not between 1 and 24 then
    raise exception 'Invalid student identity details' using errcode = '22023';
  end if;
  select opaque_token into v_token from public.student_identities where student_id = p_student;
  if v_token is null or p_rotate_token then
    v_token := 'jhl_' || replace(gen_random_uuid()::text, '-', '');
  end if;
  insert into public.student_identities(student_id, school_id, classroom_id, division, stream, roll_number, academic_year, opaque_token, active, issued_at)
  values (p_student, v_school, p_classroom, trim(p_division), p_stream, trim(p_roll), p_academic_year, v_token, true, now())
  on conflict (student_id) do update set
    classroom_id = excluded.classroom_id,
    division = excluded.division,
    stream = excluded.stream,
    roll_number = excluded.roll_number,
    academic_year = excluded.academic_year,
    opaque_token = excluded.opaque_token,
    active = true,
    issued_at = now();
  perform school_private.write_audit_log(v_school, 'upsert_student_identity', 'student_identity', p_student::text, jsonb_build_object('rotated', p_rotate_token));
  return v_token;
end $$;

create function public.verify_student_qr(p_token text)
returns table(
  student_id uuid,
  display_name text,
  grade smallint,
  classroom_name text,
  division text,
  stream text,
  roll_number text,
  academic_year text,
  school_name text
) language plpgsql security definer set search_path = '' as $$
declare v_school uuid := school_private.my_school(); v_role public.school_role := school_private.my_role();
begin
  if v_role not in ('teacher', 'admin') or v_school is null then
    raise exception 'Authorized staff access required for ID verification' using errcode = '42501';
  end if;
  perform school_private.write_audit_log(v_school, 'verify_student_qr', 'student_identity', null, jsonb_build_object('token_prefix', left(trim(coalesce(p_token, '')), 8)));
  return query
  select i.student_id, p.display_name, c.grade, c.name, i.division, i.stream, i.roll_number, i.academic_year, s.name
  from public.student_identities i
  join public.school_profiles p on p.id = i.student_id
  join public.schools s on s.id = i.school_id
  left join public.classrooms c on c.id = i.classroom_id
  where i.opaque_token = trim(coalesce(p_token, '')) and i.school_id = v_school and i.active = true;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Family emergency contacts (strictly parent/admin scoped)
-- ---------------------------------------------------------------------------
create table public.student_emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  contact_name text not null check (char_length(trim(contact_name)) between 1 and 80),
  relationship text not null check (char_length(trim(relationship)) between 1 and 40),
  phone text not null check (phone ~ '^[0-9+\-\s()]{7,20}$'),
  is_primary boolean not null default false,
  updated_by uuid references public.school_profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  student_role public.school_role generated always as ('student'::public.school_role) stored,
  foreign key (student_id, school_id, student_role) references public.school_profiles(id, school_id, role) on delete cascade
);
create index emergency_contacts_by_student on public.student_emergency_contacts(student_id);

create function public.upsert_emergency_contact(
  p_student uuid,
  p_contact_name text,
  p_relationship text,
  p_phone text,
  p_is_primary boolean default true,
  p_contact_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_school uuid; v_id uuid;
begin
  select school_id into v_school from public.school_profiles where id = p_student and role = 'student';
  if not found then
    raise exception 'Unknown student' using errcode = '22023';
  end if;
  if not (
    school_private.is_school_admin(v_school)
    or exists (select 1 from public.parent_students l where l.parent_id = auth.uid() and l.student_id = p_student and l.school_id = v_school)
  ) then
    raise exception 'Emergency contact access denied' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_contact_name, ''))) not between 1 and 80
    or char_length(trim(coalesce(p_relationship, ''))) not between 1 and 40
    or trim(coalesce(p_phone, '')) !~ '^[0-9+\-\s()]{7,20}$' then
    raise exception 'Invalid emergency contact details' using errcode = '22023';
  end if;
  if p_contact_id is not null then
    update public.student_emergency_contacts set
      contact_name = trim(p_contact_name),
      relationship = trim(p_relationship),
      phone = trim(p_phone),
      is_primary = coalesce(p_is_primary, false),
      updated_by = auth.uid(),
      updated_at = now()
    where id = p_contact_id and student_id = p_student and school_id = v_school
    returning id into v_id;
    if not found then
      raise exception 'Contact not found' using errcode = '42501';
    end if;
  else
    insert into public.student_emergency_contacts(school_id, student_id, contact_name, relationship, phone, is_primary, updated_by)
    values (v_school, p_student, trim(p_contact_name), trim(p_relationship), trim(p_phone), coalesce(p_is_primary, false), auth.uid())
    returning id into v_id;
  end if;
  perform school_private.write_audit_log(v_school, 'upsert_emergency_contact', 'student_emergency_contact', v_id::text, jsonb_build_object('student_id', p_student));
  return v_id;
end $$;

create function public.delete_emergency_contact(p_contact_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_row public.student_emergency_contacts%rowtype;
begin
  select * into v_row from public.student_emergency_contacts where id = p_contact_id;
  if not found or not (
    school_private.is_school_admin(v_row.school_id)
    or exists (select 1 from public.parent_students l where l.parent_id = auth.uid() and l.student_id = v_row.student_id)
  ) then
    raise exception 'Emergency contact delete denied' using errcode = '42501';
  end if;
  delete from public.student_emergency_contacts where id = p_contact_id;
  perform school_private.write_audit_log(v_row.school_id, 'delete_emergency_contact', 'student_emergency_contact', p_contact_id::text, jsonb_build_object('student_id', v_row.student_id));
end $$;

-- ---------------------------------------------------------------------------
-- 7. Parent-teacher meeting (PTM) scheduler & private meeting notes
-- ---------------------------------------------------------------------------
create table public.ptm_availability (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  teacher_id uuid not null,
  slot_date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  location text not null default 'School conference room' check (char_length(trim(location)) between 1 and 80),
  is_active boolean not null default true,
  teacher_role public.school_role generated always as ('teacher'::public.school_role) stored,
  foreign key (teacher_id, school_id, teacher_role) references public.school_profiles(id, school_id, role) on delete cascade
);
create index ptm_availability_by_school on public.ptm_availability(school_id, slot_date, start_time);

create table public.ptm_appointments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  slot_id uuid references public.ptm_availability(id) on delete set null,
  teacher_id uuid not null,
  parent_id uuid not null,
  student_id uuid not null,
  slot_date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  topic text not null check (char_length(trim(topic)) between 2 and 200),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rescheduled', 'cancelled')),
  updated_at timestamptz not null default now(),
  foreign key (parent_id, student_id) references public.parent_students(parent_id, student_id) on delete cascade
);
create index ptm_appointments_by_school on public.ptm_appointments(school_id, slot_date, start_time);
create unique index ptm_appointments_unique_active_start
  on public.ptm_appointments(teacher_id, slot_date, start_time)
  where status <> 'cancelled';

create table public.ptm_private_notes (
  appointment_id uuid primary key references public.ptm_appointments(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  author_id uuid not null references public.school_profiles(id) on delete cascade,
  visibility text not null default 'participants' check (visibility in ('teacher_only', 'participants')),
  notes text not null check (char_length(trim(notes)) between 1 and 1500),
  updated_at timestamptz not null default now()
);

create function public.publish_ptm_availability(
  p_date date,
  p_start time,
  p_end time,
  p_location text default 'School conference room',
  p_teacher uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := school_private.my_school();
  v_target_teacher uuid := coalesce(p_teacher, auth.uid());
  v_id uuid;
begin
  if not (
    (school_private.my_role() = 'teacher' and v_target_teacher = auth.uid())
    or school_private.is_school_admin(v_school)
  ) then
    raise exception 'PTM availability access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.school_profiles where id = v_target_teacher and school_id = v_school and role = 'teacher') then
    raise exception 'Teacher does not belong to this school' using errcode = '42501';
  end if;
  if p_date is null or p_start is null or p_end is null or p_end <= p_start or char_length(trim(coalesce(p_location, ''))) not between 1 and 80 then
    raise exception 'Invalid PTM availability slot' using errcode = '22023';
  end if;
  insert into public.ptm_availability(school_id, teacher_id, slot_date, start_time, end_time, location)
  values (v_school, v_target_teacher, p_date, p_start, p_end, trim(p_location))
  returning id into v_id;
  return v_id;
end $$;

create function public.book_ptm_appointment(p_slot uuid, p_student uuid, p_topic text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_slot public.ptm_availability%rowtype; v_id uuid;
begin
  select * into v_slot from public.ptm_availability where id = p_slot and is_active = true for update;
  if not found then
    raise exception 'Availability slot not found' using errcode = '22023';
  end if;
  if school_private.my_role() <> 'parent' or not exists (
    select 1 from public.parent_students l where l.parent_id = auth.uid() and l.student_id = p_student and l.school_id = v_slot.school_id
  ) then
    raise exception 'Parent-student authorization required' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_topic, ''))) not between 2 and 200 then
    raise exception 'Meeting topic is required' using errcode = '22023';
  end if;
  perform 1 from public.school_profiles
    where id = v_slot.teacher_id and school_id = v_slot.school_id
    for update;
  if exists (
    select 1 from public.ptm_appointments a
    where a.teacher_id = v_slot.teacher_id and a.slot_date = v_slot.slot_date
      and a.status <> 'cancelled' and a.start_time < v_slot.end_time and a.end_time > v_slot.start_time
  ) then
    raise exception 'This time overlaps an existing appointment' using errcode = '22023';
  end if;
  insert into public.ptm_appointments(school_id, slot_id, teacher_id, parent_id, student_id, slot_date, start_time, end_time, topic, status)
  values (v_slot.school_id, v_slot.id, v_slot.teacher_id, auth.uid(), p_student, v_slot.slot_date, v_slot.start_time, v_slot.end_time, trim(p_topic), 'requested')
  returning id into v_id;
  return v_id;
end $$;

create function public.update_ptm_appointment(
  p_appointment uuid,
  p_status text,
  p_new_date date default null,
  p_new_start time default null,
  p_new_end time default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_appt public.ptm_appointments%rowtype; v_staff boolean;
begin
  select * into v_appt from public.ptm_appointments where id = p_appointment for update;
  if not found then
    raise exception 'Appointment not found' using errcode = '22023';
  end if;
  v_staff := school_private.is_school_admin(v_appt.school_id) or v_appt.teacher_id = auth.uid();
  if not (v_staff or v_appt.parent_id = auth.uid()) then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  if p_status not in ('approved', 'rescheduled', 'cancelled') then
    raise exception 'Invalid appointment status' using errcode = '22023';
  end if;
  if p_status = 'approved' and not v_staff then
    raise exception 'Only the teacher or administrator can approve appointments' using errcode = '42501';
  end if;
  if p_status = 'rescheduled' and (p_new_date is null or p_new_start is null or p_new_end is null or p_new_end <= p_new_start) then
    raise exception 'Provide a valid rescheduled date and time window' using errcode = '22023';
  end if;
  if p_status = 'rescheduled' then
    perform 1 from public.school_profiles
      where id = v_appt.teacher_id and school_id = v_appt.school_id
      for update;
    if exists (
      select 1 from public.ptm_appointments a
      where a.id <> p_appointment and a.teacher_id = v_appt.teacher_id and a.slot_date = p_new_date
        and a.status <> 'cancelled' and a.start_time < p_new_end and a.end_time > p_new_start
    ) then
      raise exception 'This time overlaps an existing appointment' using errcode = '22023';
    end if;
  end if;
  update public.ptm_appointments set
    status = p_status,
    slot_date = coalesce(p_new_date, slot_date),
    start_time = coalesce(p_new_start, start_time),
    end_time = coalesce(p_new_end, end_time),
    updated_at = now()
  where id = p_appointment;
end $$;

create function public.save_ptm_note(p_appointment uuid, p_notes text, p_visibility text default 'participants')
returns void language plpgsql security definer set search_path = '' as $$
declare v_appt public.ptm_appointments%rowtype; v_staff boolean;
begin
  select * into v_appt from public.ptm_appointments where id = p_appointment for update;
  if not found then
    raise exception 'Appointment not found' using errcode = '22023';
  end if;
  v_staff := school_private.is_school_admin(v_appt.school_id) or v_appt.teacher_id = auth.uid();
  if not (v_staff or v_appt.parent_id = auth.uid()) then
    raise exception 'Meeting note access denied' using errcode = '42501';
  end if;
  if p_visibility not in ('teacher_only', 'participants') or (p_visibility = 'teacher_only' and not v_staff) then
    raise exception 'Invalid meeting note visibility' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_notes, ''))) not between 1 and 1500 then
    raise exception 'Meeting note must be 1 to 1500 characters' using errcode = '22023';
  end if;
  if not v_staff and exists (
    select 1 from public.ptm_private_notes
    where appointment_id = p_appointment and visibility = 'teacher_only'
  ) then
    raise exception 'A parent cannot replace a staff-only meeting note' using errcode = '42501';
  end if;
  insert into public.ptm_private_notes(appointment_id, school_id, author_id, visibility, notes, updated_at)
  values (p_appointment, v_appt.school_id, auth.uid(), p_visibility, trim(p_notes), now())
  on conflict (appointment_id) do update set
    author_id = auth.uid(),
    visibility = excluded.visibility,
    notes = excluded.notes,
    updated_at = now();
end $$;

-- ---------------------------------------------------------------------------
-- 8. Student feedback & safeguarding portal (anonymous identity protection)
-- ---------------------------------------------------------------------------
create table public.student_feedback (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid references public.school_profiles(id) on delete set null,
  category text not null check (category in ('academic', 'facilities', 'safety_safeguarding', 'wellbeing', 'general')),
  is_anonymous boolean not null default false,
  is_urgent_safeguarding boolean not null default false,
  subject_area text not null default '' check (char_length(subject_area) <= 80),
  message text not null check (char_length(trim(message)) between 5 and 1200),
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'resolved', 'escalated')),
  admin_response text not null default '' check (char_length(admin_response) <= 500),
  reviewed_by uuid references public.school_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index student_feedback_by_school on public.student_feedback(school_id, created_at desc);

-- Private ownership mapping so anonymous feedback retains NULL student_id on the public table
-- while still allowing the submitting student to track their own feedback status.
create table school_private.feedback_submitters (
  feedback_id uuid primary key references public.student_feedback(id) on delete cascade,
  student_id uuid not null references public.school_profiles(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade
);

create function school_private.is_feedback_author(p_feedback uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from school_private.feedback_submitters s
    where s.feedback_id = p_feedback and s.student_id = (select auth.uid())
  )
$$;

create function public.submit_student_feedback(
  p_category text,
  p_message text,
  p_is_anonymous boolean default false,
  p_is_urgent boolean default false,
  p_subject_area text default ''
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := school_private.my_school();
  v_id uuid;
  v_urgent boolean := coalesce(p_is_urgent, false) or p_category = 'safety_safeguarding';
  v_anon boolean := coalesce(p_is_anonymous, false);
begin
  if school_private.my_role() is distinct from 'student' or v_school is null then
    raise exception 'Student access required to submit feedback' using errcode = '42501';
  end if;
  if p_category not in ('academic', 'facilities', 'safety_safeguarding', 'wellbeing', 'general')
    or char_length(trim(coalesce(p_message, ''))) not between 5 and 1200 then
    raise exception 'Invalid feedback category or message' using errcode = '22023';
  end if;
  insert into public.student_feedback(school_id, student_id, category, is_anonymous, is_urgent_safeguarding, subject_area, message, status)
  values (
    v_school,
    case when v_anon then null else auth.uid() end,
    p_category,
    v_anon,
    v_urgent,
    left(trim(coalesce(p_subject_area, '')), 80),
    trim(p_message),
    case when v_urgent then 'escalated' else 'submitted' end
  ) returning id into v_id;

  insert into school_private.feedback_submitters(feedback_id, student_id, school_id)
  values (v_id, auth.uid(), v_school);

  if v_urgent then
    perform school_private.write_audit_log(
      v_school, 'safeguarding_report_submitted', 'student_feedback', v_id::text,
      jsonb_build_object('anonymous', v_anon, 'category', p_category)
    );
  end if;
  return v_id;
end $$;

create function public.review_student_feedback(p_feedback uuid, p_status text, p_response text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_fb public.student_feedback%rowtype;
begin
  select * into v_fb from public.student_feedback where id = p_feedback;
  if not found or not school_private.is_school_admin(v_fb.school_id) then
    raise exception 'Administrator access required to review feedback' using errcode = '42501';
  end if;
  if p_status not in ('submitted', 'in_review', 'resolved', 'escalated') then
    raise exception 'Invalid feedback status' using errcode = '22023';
  end if;
  update public.student_feedback set
    status = p_status,
    admin_response = left(trim(coalesce(p_response, '')), 500),
    reviewed_by = auth.uid(),
    updated_at = now()
  where id = p_feedback;
  perform school_private.write_audit_log(
    v_fb.school_id, 'review_student_feedback', 'student_feedback', p_feedback::text,
    jsonb_build_object('status', p_status, 'urgent', v_fb.is_urgent_safeguarding)
  );
end $$;

-- ---------------------------------------------------------------------------
-- 9. Row Level Security, Grants, and Function Permissions
-- ---------------------------------------------------------------------------
alter table public.school_settings enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.classroom_details enable row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_audit_history enable row level security;
alter table public.attendance_notifications enable row level security;
alter table public.leave_requests enable row level security;
alter table public.student_identities enable row level security;
alter table public.student_emergency_contacts enable row level security;
alter table public.ptm_availability enable row level security;
alter table public.ptm_appointments enable row level security;
alter table public.ptm_private_notes enable row level security;
alter table public.student_feedback enable row level security;

revoke all on
  public.school_settings, public.admin_audit_logs, public.classroom_details,
  public.attendance_records, public.attendance_audit_history, public.attendance_notifications,
  public.leave_requests, public.student_identities, public.student_emergency_contacts,
  public.ptm_availability, public.ptm_appointments, public.ptm_private_notes, public.student_feedback
from public, anon, authenticated;
revoke all on school_private.feedback_submitters from public, anon, authenticated;

grant select on
  public.school_settings, public.admin_audit_logs, public.classroom_details,
  public.attendance_records, public.attendance_audit_history, public.attendance_notifications,
  public.leave_requests, public.student_identities, public.student_emergency_contacts,
  public.ptm_availability, public.ptm_appointments, public.ptm_private_notes, public.student_feedback
to authenticated;

create policy school_settings_visible on public.school_settings for select to authenticated
  using (school_id = (select school_private.my_school()));

create policy admin_audit_visible on public.admin_audit_logs for select to authenticated
  using (school_private.is_school_admin(school_id));

create policy classroom_details_visible on public.classroom_details for select to authenticated
  using (school_private.can_read_class(classroom_id));

create policy attendance_visible on public.attendance_records for select to authenticated
  using (
    student_id = (select auth.uid())
    or school_private.is_school_admin(school_id)
    or school_private.teaches(classroom_id)
    or exists (select 1 from public.parent_students l where l.parent_id = (select auth.uid()) and l.student_id = attendance_records.student_id)
  );

create policy attendance_audit_visible on public.attendance_audit_history for select to authenticated
  using (
    student_id = (select auth.uid())
    or school_private.is_school_admin(school_id)
    or school_private.teaches(classroom_id)
    or exists (select 1 from public.parent_students l where l.parent_id = (select auth.uid()) and l.student_id = attendance_audit_history.student_id)
  );

create policy attendance_notifications_visible on public.attendance_notifications for select to authenticated
  using (
    student_id = (select auth.uid())
    or school_private.is_school_admin(school_id)
    or exists (select 1 from public.parent_students l where l.parent_id = (select auth.uid()) and l.student_id = attendance_notifications.student_id)
  );

create policy leave_requests_visible on public.leave_requests for select to authenticated
  using (
    student_id = (select auth.uid())
    or submitted_by = (select auth.uid())
    or school_private.is_school_admin(school_id)
    or school_private.teaches(classroom_id)
    or exists (select 1 from public.parent_students l where l.parent_id = (select auth.uid()) and l.student_id = leave_requests.student_id)
  );

create policy student_identities_visible on public.student_identities for select to authenticated
  using (
    student_id = (select auth.uid())
    or school_private.is_school_admin(school_id)
    or exists (select 1 from public.parent_students l where l.parent_id = (select auth.uid()) and l.student_id = student_identities.student_id)
    or exists (select 1 from public.classroom_members m where m.profile_id = student_identities.student_id and school_private.teaches(m.classroom_id))
  );

create policy emergency_contacts_visible on public.student_emergency_contacts for select to authenticated
  using (
    school_private.is_school_admin(school_id)
    or exists (select 1 from public.parent_students l where l.parent_id = (select auth.uid()) and l.student_id = student_emergency_contacts.student_id)
  );

create policy ptm_availability_visible on public.ptm_availability for select to authenticated
  using (school_id = (select school_private.my_school()));

create policy ptm_appointments_visible on public.ptm_appointments for select to authenticated
  using (
    teacher_id = (select auth.uid())
    or parent_id = (select auth.uid())
    or school_private.is_school_admin(school_id)
  );

create policy ptm_private_notes_visible on public.ptm_private_notes for select to authenticated
  using (
    exists (
      select 1 from public.ptm_appointments a where a.id = ptm_private_notes.appointment_id and (
        school_private.is_school_admin(a.school_id)
        or a.teacher_id = (select auth.uid())
        or (ptm_private_notes.visibility = 'participants' and a.parent_id = (select auth.uid()))
      )
    )
  );

create policy student_feedback_visible on public.student_feedback for select to authenticated
  using (
    school_private.is_school_admin(school_id)
    or school_private.is_feedback_author(id)
  );

-- Allow parents and teachers in the same school to see teacher/parent display names for PTM scheduling
-- while preserving strict student isolation from Batch 3.
drop policy if exists profile_visible on public.school_profiles;
create policy profile_visible on public.school_profiles for select to authenticated using (
  id = (select auth.uid())
  or school_private.is_school_admin(school_id)
  or school_private.can_read_student(id)
  or (school_id = (select school_private.my_school()) and role = 'teacher' and school_private.my_role() = 'parent')
  or (school_private.my_role() = 'teacher' and role = 'parent' and exists (
    select 1 from public.parent_students l
    join public.classroom_members m on m.profile_id = l.student_id
    where l.parent_id = school_profiles.id and school_private.teaches(m.classroom_id)
  ))
);

revoke execute on all functions in schema school_private from public, anon, authenticated;
grant execute on function
  school_private.my_school(),
  school_private.my_role(),
  school_private.is_school_admin(uuid),
  school_private.teaches(uuid),
  school_private.can_read_class(uuid),
  school_private.can_read_student(uuid, smallint),
  school_private.can_read_assignment(uuid),
  school_private.can_read_submission(uuid, uuid),
  school_private.can_enroll(uuid),
  school_private.academic_teaches(uuid, text),
  school_private.academic_enrolled(uuid, text),
  school_private.can_read_academic_attempt(uuid, uuid, text),
  school_private.is_feedback_author(uuid)
to authenticated;

revoke execute on function
  public.update_school_attendance_settings(smallint, smallint),
  public.upsert_classroom_details(uuid, text, text, smallint, uuid),
  public.mark_attendance_bulk(uuid, date, text, text, smallint, jsonb, text),
  public.mark_attendance_notification_read(uuid),
  public.submit_leave_request(uuid, uuid, date, date, text),
  public.review_leave_request(uuid, text, text),
  public.upsert_student_identity(uuid, uuid, text, text, text, text, boolean),
  public.verify_student_qr(text),
  public.upsert_emergency_contact(uuid, text, text, text, boolean, uuid),
  public.delete_emergency_contact(uuid),
  public.publish_ptm_availability(date, time, time, text, uuid),
  public.book_ptm_appointment(uuid, uuid, text),
  public.update_ptm_appointment(uuid, text, date, time, time),
  public.save_ptm_note(uuid, text, text),
  public.submit_student_feedback(text, text, boolean, boolean, text),
  public.review_student_feedback(uuid, text, text)
from public, anon;

grant execute on function
  public.update_school_attendance_settings(smallint, smallint),
  public.upsert_classroom_details(uuid, text, text, smallint, uuid),
  public.mark_attendance_bulk(uuid, date, text, text, smallint, jsonb, text),
  public.mark_attendance_notification_read(uuid),
  public.submit_leave_request(uuid, uuid, date, date, text),
  public.review_leave_request(uuid, text, text),
  public.upsert_student_identity(uuid, uuid, text, text, text, text, boolean),
  public.verify_student_qr(text),
  public.upsert_emergency_contact(uuid, text, text, text, boolean, uuid),
  public.delete_emergency_contact(uuid),
  public.publish_ptm_availability(date, time, time, text, uuid),
  public.book_ptm_appointment(uuid, uuid, text),
  public.update_ptm_appointment(uuid, text, date, time, time),
  public.save_ptm_note(uuid, text, text),
  public.submit_student_feedback(text, text, boolean, boolean, text),
  public.review_student_feedback(uuid, text, text)
to authenticated;
