-- Identity helpers, integrity triggers, audit log, grants and row-level security

-- Identity helpers ----------------------------------------------------------------
-- SECURITY DEFINER so they can read employees regardless of the caller's RLS.
-- Each one only ever answers questions about the calling user (auth.uid()).

create or replace function private.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Singapore')::date
$$;

create or replace function private.current_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.employees e where e.user_id = (select auth.uid()) and e.is_active
$$;

create or replace function private.is_hr() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select e.is_hr_admin from public.employees e where e.user_id = (select auth.uid()) and e.is_active),
    false)
$$;

create or replace function private.hod_department_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(d.id), '{}')
  from public.departments d
  where d.hod_id is not null and d.hod_id = private.current_employee_id()
$$;

create or replace function private.is_ro_of(p_employee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.employees e
    where e.id = p_employee and e.reporting_officer_id = private.current_employee_id()
  )
$$;

-- Can the caller see this employee's training data? Self, their RO, their HOD, or HR.
create or replace function private.can_view_employee(p_employee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_employee = private.current_employee_id()
      or private.is_hr()
      or private.is_ro_of(p_employee)
      or exists (
        select 1 from public.employees e
        where e.id = p_employee and e.department_id = any (private.hod_department_ids())
      )
$$;

create or replace function private.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.value #>> '{}')::int from public.settings s where s.key = p_key), p_default)
$$;

-- Integrity triggers ----------------------------------------------------------------

-- Reporting lines must not loop (A reports to B reports to A)
create or replace function private.check_reporting_line() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_current uuid := new.reporting_officer_id;
  v_depth int := 0;
begin
  while v_current is not null loop
    if v_current = new.id then
      raise exception 'This reporting officer would create a loop in the reporting structure.';
    end if;
    v_depth := v_depth + 1;
    exit when v_depth > 100;
    select e.reporting_officer_id into v_current from public.employees e where e.id = v_current;
  end loop;
  if tg_op = 'UPDATE' and old.user_id is not null and old.user_id = (select auth.uid())
     and ((old.is_hr_admin and not new.is_hr_admin) or (old.is_active and not new.is_active)) then
    raise exception 'You cannot remove your own HR access or deactivate your own account.';
  end if;
  return new;
end $$;
create trigger employees_reporting_line before insert or update on public.employees
  for each row execute function private.check_reporting_line();

-- A head of department must be an active member of that department
create or replace function private.check_department_hod() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.hod_id is not null and not exists (
    select 1 from public.employees e where e.id = new.hod_id and e.department_id = new.id and e.is_active
  ) then
    raise exception 'The head of department must be an active employee of this department.';
  end if;
  return new;
end $$;
create trigger departments_hod_check before insert or update of hod_id on public.departments
  for each row execute function private.check_department_hod();

-- Course lifecycle rules that direct table edits must respect
create or replace function private.check_course_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled'
     and coalesce(current_setting('app.via_rpc', true), '') <> 'cancel_course' then
    raise exception 'Use "Cancel course" so that registered employees are notified.';
  end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'A cancelled course cannot be reopened. Create a new course instead.';
  end if;
  if old.status = 'published' and new.status = 'draft' and exists (
    select 1 from public.applications a
    where a.course_id = new.id and a.status in ('pending_ro', 'pending_hod', 'approved', 'waitlisted', 'completed')
  ) then
    raise exception 'This course already has applications, so it cannot go back to draft.';
  end if;
  if new.max_participants < new.seats_taken then
    raise exception 'Maximum participants cannot be lower than the % seats already taken.', new.seats_taken;
  end if;
  return new;
end $$;
create trigger courses_update_check before update on public.courses
  for each row execute function private.check_course_update();

-- Audit log ---------------------------------------------------------------------------

create or replace function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_emp_id uuid;
  v_emp_name text;
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;
  -- ignore no-op updates and pure seat-count/timestamp changes
  if tg_op = 'UPDATE' and (v_old - 'updated_at' - 'seats_taken') = (v_new - 'updated_at' - 'seats_taken') then
    return new;
  end if;
  select e.id, e.full_name into v_emp_id, v_emp_name from public.employees e where e.user_id = v_actor;
  insert into public.audit_logs (actor_user_id, actor_employee_id, actor_name, action, table_name, record_id, old_data, new_data, reason)
  values (
    v_actor, v_emp_id,
    coalesce(v_emp_name, case when v_actor is null then 'System' else 'Unknown user' end),
    lower(tg_op), tg_table_name, coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'key', v_old ->> 'key'),
    v_old, v_new, nullif(current_setting('app.audit_reason', true), '')
  );
  return coalesce(new, old);
end $$;

create trigger audit_departments after insert or update or delete on public.departments for each row execute function private.audit_row();
create trigger audit_employees after insert or update or delete on public.employees for each row execute function private.audit_row();
create trigger audit_job_roles after insert or update or delete on public.job_roles for each row execute function private.audit_row();
create trigger audit_categories after insert or update or delete on public.training_categories for each row execute function private.audit_row();
create trigger audit_requirements after insert or update or delete on public.mandatory_requirements for each row execute function private.audit_row();
create trigger audit_courses after insert or update or delete on public.courses for each row execute function private.audit_row();
create trigger audit_records after insert or update or delete on public.training_records for each row execute function private.audit_row();
create trigger audit_budgets after insert or update or delete on public.budgets for each row execute function private.audit_row();
create trigger audit_expenditures after insert or update or delete on public.expenditures for each row execute function private.audit_row();
create trigger audit_settings after insert or update or delete on public.settings for each row execute function private.audit_row();

-- Grants -------------------------------------------------------------------------------
-- anon gets nothing. Workflow tables are read-only for signed-in users: every change goes
-- through SECURITY DEFINER functions that apply the business rules.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

revoke insert, update, delete, truncate on
  public.applications, public.application_events, public.training_records,
  public.notifications, public.audit_logs
from authenticated;

-- seats_taken is maintained only by the workflow functions
revoke insert, update on public.courses from authenticated;
grant insert (code, title, description, category_id, delivery, is_mandatory, requirement_id, provider,
  start_date, end_date, start_time, end_time, venue, max_participants, fee, training_hours,
  registration_deadline, certificate_validity_months, target_department_ids, target_job_role_ids,
  status, created_by)
  on public.courses to authenticated;
grant update (code, title, description, category_id, delivery, is_mandatory, requirement_id, provider,
  start_date, end_date, start_time, end_time, venue, max_participants, fee, training_hours,
  registration_deadline, certificate_validity_months, target_department_ids, target_job_role_ids, status)
  on public.courses to authenticated;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.today(), private.current_employee_id(), private.is_hr(), private.hod_department_ids(),
  private.is_ro_of(uuid), private.can_view_employee(uuid)
to authenticated;

-- Row-level security ----------------------------------------------------------------------

alter table public.departments enable row level security;
alter table public.job_roles enable row level security;
alter table public.training_categories enable row level security;
alter table public.employees enable row level security;
alter table public.mandatory_requirements enable row level security;
alter table public.courses enable row level security;
alter table public.applications enable row level security;
alter table public.application_events enable row level security;
alter table public.training_records enable row level security;
alter table public.budgets enable row level security;
alter table public.expenditures enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.settings enable row level security;

-- Reference data: readable by every signed-in employee, managed by HR
create policy departments_read on public.departments for select to authenticated using (true);
create policy departments_hr_insert on public.departments for insert to authenticated with check ((select private.is_hr()));
create policy departments_hr_update on public.departments for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));
create policy departments_hr_delete on public.departments for delete to authenticated using ((select private.is_hr()));

create policy job_roles_read on public.job_roles for select to authenticated using (true);
create policy job_roles_hr_insert on public.job_roles for insert to authenticated with check ((select private.is_hr()));
create policy job_roles_hr_update on public.job_roles for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));
create policy job_roles_hr_delete on public.job_roles for delete to authenticated using ((select private.is_hr()));

create policy categories_read on public.training_categories for select to authenticated using (true);
create policy categories_hr_insert on public.training_categories for insert to authenticated with check ((select private.is_hr()));
create policy categories_hr_update on public.training_categories for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));
create policy categories_hr_delete on public.training_categories for delete to authenticated using ((select private.is_hr()));

create policy requirements_read on public.mandatory_requirements for select to authenticated using (true);
create policy requirements_hr_insert on public.mandatory_requirements for insert to authenticated with check ((select private.is_hr()));
create policy requirements_hr_update on public.mandatory_requirements for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));
create policy requirements_hr_delete on public.mandatory_requirements for delete to authenticated using ((select private.is_hr()));

create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_hr_update on public.settings for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));

-- Employees: self, direct reports (RO), own department (HOD), everyone (HR)
create policy employees_read on public.employees for select to authenticated using (
  user_id = (select auth.uid())
  or (select private.is_hr())
  or reporting_officer_id = (select private.current_employee_id())
  or department_id = any ((select private.hod_department_ids())::uuid[])
);
create policy employees_hr_insert on public.employees for insert to authenticated with check ((select private.is_hr()));
create policy employees_hr_update on public.employees for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));

-- Courses: drafts are visible to HR only
create policy courses_read on public.courses for select to authenticated using (status <> 'draft' or (select private.is_hr()));
create policy courses_hr_insert on public.courses for insert to authenticated with check ((select private.is_hr()));
create policy courses_hr_update on public.courses for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));

-- Applications and their history
create policy applications_read on public.applications for select to authenticated using (
  employee_id = (select private.current_employee_id())
  or ro_id = (select private.current_employee_id())
  or hod_id = (select private.current_employee_id())
  or department_id = any ((select private.hod_department_ids())::uuid[])
  or (select private.is_hr())
  or private.is_ro_of(employee_id)
);
create policy application_events_read on public.application_events for select to authenticated using (
  exists (select 1 from public.applications a where a.id = application_id)
);

-- Training records
create policy training_records_read on public.training_records for select to authenticated using (
  private.can_view_employee(employee_id)
);

-- Budget: HR, and HODs for their own departments
create policy budgets_read on public.budgets for select to authenticated using (
  (select private.is_hr()) or department_id = any ((select private.hod_department_ids())::uuid[])
);
create policy budgets_hr_insert on public.budgets for insert to authenticated with check ((select private.is_hr()));
create policy budgets_hr_update on public.budgets for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));
create policy budgets_hr_delete on public.budgets for delete to authenticated using ((select private.is_hr()));

create policy expenditures_read on public.expenditures for select to authenticated using (
  (select private.is_hr()) or department_id = any ((select private.hod_department_ids())::uuid[])
);
create policy expenditures_hr_insert on public.expenditures for insert to authenticated with check ((select private.is_hr()));
create policy expenditures_hr_update on public.expenditures for update to authenticated using ((select private.is_hr())) with check ((select private.is_hr()));
create policy expenditures_hr_delete on public.expenditures for delete to authenticated using ((select private.is_hr()));

-- Notifications: own only
create policy notifications_read on public.notifications for select to authenticated using (
  recipient_id = (select private.current_employee_id())
);

-- Audit log: HR only
create policy audit_logs_read on public.audit_logs for select to authenticated using ((select private.is_hr()));

-- Certificate storage ---------------------------------------------------------------------
-- Private bucket, PDF only, 5 MB. Files live at <employee_id>/<record_id>-<random>.pdf

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certificates', 'certificates', false, 5242880, array['application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists certificates_read on storage.objects;
drop policy if exists certificates_hr_insert on storage.objects;
drop policy if exists certificates_hr_update on storage.objects;
drop policy if exists certificates_hr_delete on storage.objects;

create policy certificates_read on storage.objects for select to authenticated using (
  bucket_id = 'certificates'
  and ((select private.is_hr()) or (storage.foldername(name))[1] = (select private.current_employee_id())::text)
);
create policy certificates_hr_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'certificates' and (select private.is_hr())
);
create policy certificates_hr_update on storage.objects for update to authenticated using (
  bucket_id = 'certificates' and (select private.is_hr())
);
create policy certificates_hr_delete on storage.objects for delete to authenticated using (
  bucket_id = 'certificates' and (select private.is_hr())
);
