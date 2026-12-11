-- Training Management System: core schema
-- All money is SGD numeric(12,2). All dates are Asia/Singapore local dates.

create schema if not exists private;

create type public.app_status as enum (
  'pending_ro', 'pending_hod', 'approved', 'rejected', 'waitlisted', 'withdrawn', 'completed'
);
create type public.attendance_status as enum ('attended', 'absent', 'incomplete');
create type public.course_status as enum ('draft', 'published', 'cancelled');
create type public.delivery_mode as enum ('internal', 'external');
create type public.payment_status as enum ('unpaid', 'partially_paid', 'paid');
create type public.expenditure_kind as enum ('course_fee', 'cancellation_charge', 'other');
create type public.email_status as enum ('pending', 'not_configured', 'sent', 'failed');

create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Organisation ---------------------------------------------------------------

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{2,10}$'),
  name text not null unique check (char_length(name) between 2 and 100),
  hod_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.job_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 100),
  created_at timestamptz not null default now()
);

create table public.training_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 100),
  created_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  employee_no text not null unique check (employee_no ~ '^[A-Z0-9-]{3,20}$'),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or phone ~ '^[0-9 +()-]{6,20}$'),
  department_id uuid not null references public.departments (id),
  job_role_id uuid references public.job_roles (id),
  designation text not null check (char_length(designation) between 2 and 100),
  reporting_officer_id uuid references public.employees (id) on delete set null,
  hire_date date not null,
  is_active boolean not null default true,
  is_hr_admin boolean not null default false,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employees_not_own_ro check (reporting_officer_id is null or reporting_officer_id <> id)
);
create unique index employees_email_lower_idx on public.employees (lower(email));
create index employees_department_idx on public.employees (department_id);
create index employees_ro_idx on public.employees (reporting_officer_id);
create index employees_job_role_idx on public.employees (job_role_id);

alter table public.departments
  add constraint departments_hod_fk foreign key (hod_id) references public.employees (id) on delete set null;
create index departments_hod_idx on public.departments (hod_id);

-- Mandatory training requirements -------------------------------------------

create table public.mandatory_requirements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{2,20}$'),
  name text not null check (char_length(name) between 3 and 150),
  description text not null default '',
  validity_months int check (validity_months is null or validity_months between 1 and 120),
  due_within_days int not null default 90 check (due_within_days between 1 and 730),
  applies_to_all boolean not null default false,
  department_ids uuid[] not null default '{}',
  job_role_ids uuid[] not null default '{}',
  designations text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint requirement_has_target check (
    applies_to_all or cardinality(department_ids) > 0 or cardinality(job_role_ids) > 0 or cardinality(designations) > 0
  )
);

-- Courses ----------------------------------------------------------------------

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,20}$'),
  title text not null check (char_length(title) between 3 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  category_id uuid not null references public.training_categories (id),
  delivery public.delivery_mode not null,
  is_mandatory boolean not null default false,
  requirement_id uuid references public.mandatory_requirements (id),
  provider text not null check (char_length(provider) between 2 and 150),
  start_date date not null,
  end_date date not null,
  start_time time not null,
  end_time time not null,
  venue text not null check (char_length(venue) between 2 and 200),
  max_participants int not null check (max_participants between 1 and 1000),
  seats_taken int not null default 0 check (seats_taken >= 0),
  fee numeric(12, 2) not null default 0 check (fee >= 0),
  training_hours numeric(6, 2) not null check (training_hours > 0 and training_hours <= 500),
  registration_deadline date not null,
  certificate_validity_months int check (certificate_validity_months is null or certificate_validity_months between 1 and 120),
  target_department_ids uuid[] not null default '{}',
  target_job_role_ids uuid[] not null default '{}',
  status public.course_status not null default 'draft',
  cancelled_reason text,
  created_by uuid references public.employees (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_dates check (end_date >= start_date),
  constraint course_times check (end_time > start_time),
  constraint course_deadline check (registration_deadline <= start_date),
  constraint course_mandatory_requirement check (not is_mandatory or requirement_id is not null),
  constraint course_seats check (seats_taken <= max_participants)
);
create index courses_category_idx on public.courses (category_id);
create index courses_requirement_idx on public.courses (requirement_id);
create index courses_start_idx on public.courses (start_date);
create index courses_created_by_idx on public.courses (created_by);

-- Applications -------------------------------------------------------------------

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id),
  employee_id uuid not null references public.employees (id),
  department_id uuid not null references public.departments (id),
  status public.app_status not null,
  holds_seat boolean not null default false,
  ro_id uuid references public.employees (id) on delete set null,
  hod_id uuid references public.employees (id) on delete set null,
  cost numeric(12, 2) not null default 0 check (cost >= 0),
  fiscal_year int not null check (fiscal_year between 2000 and 2100),
  justification text,
  waitlisted_at timestamptz,
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint seat_only_when_active check (
    not holds_seat or status in ('pending_ro', 'pending_hod', 'approved', 'completed')
  )
);
-- One live application per employee per course (prevents duplicates, also under concurrency)
create unique index applications_one_active_idx on public.applications (course_id, employee_id)
  where status in ('pending_ro', 'pending_hod', 'approved', 'waitlisted', 'completed');
create index applications_course_idx on public.applications (course_id, status);
create index applications_employee_idx on public.applications (employee_id, status);
create index applications_department_idx on public.applications (department_id, fiscal_year);
create index applications_ro_idx on public.applications (ro_id) where status = 'pending_ro';
create index applications_hod_idx on public.applications (hod_id) where status = 'pending_hod';
create index applications_waitlist_idx on public.applications (course_id, waitlisted_at) where status = 'waitlisted';

create table public.application_events (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.applications (id) on delete cascade,
  actor_id uuid references public.employees (id) on delete set null,
  actor_name text not null,
  action text not null,
  from_status public.app_status,
  to_status public.app_status,
  comment text,
  created_at timestamptz not null default now()
);
create index application_events_app_idx on public.application_events (application_id, created_at);
create index application_events_actor_idx on public.application_events (actor_id);

-- Training records ------------------------------------------------------------------

create table public.training_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  application_id uuid unique references public.applications (id),
  course_id uuid references public.courses (id),
  requirement_id uuid references public.mandatory_requirements (id),
  category_id uuid references public.training_categories (id),
  title text not null check (char_length(title) between 3 and 200),
  provider text,
  start_date date not null,
  end_date date not null,
  attendance public.attendance_status not null,
  actual_hours numeric(6, 2) not null default 0 check (actual_hours >= 0 and actual_hours <= 500),
  certificate_path text,
  certificate_issued_on date,
  certificate_expires_on date,
  remarks text check (remarks is null or char_length(remarks) <= 1000),
  recorded_by uuid references public.employees (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint record_dates check (end_date >= start_date),
  constraint record_cert_dates check (
    certificate_expires_on is null or certificate_issued_on is null or certificate_expires_on >= certificate_issued_on
  ),
  constraint record_absent_hours check (attendance <> 'absent' or actual_hours = 0)
);
create index training_records_employee_idx on public.training_records (employee_id, end_date desc);
create index training_records_course_idx on public.training_records (course_id);
create index training_records_requirement_idx on public.training_records (requirement_id, employee_id);
create index training_records_category_idx on public.training_records (category_id);
create index training_records_expiry_idx on public.training_records (certificate_expires_on);
create index training_records_recorded_by_idx on public.training_records (recorded_by);

-- Budget -------------------------------------------------------------------------------

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id),
  fiscal_year int not null check (fiscal_year between 2000 and 2100),
  amount numeric(14, 2) not null check (amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, fiscal_year)
);

create table public.expenditures (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id),
  fiscal_year int not null check (fiscal_year between 2000 and 2100),
  kind public.expenditure_kind not null,
  course_id uuid references public.courses (id),
  application_id uuid references public.applications (id),
  description text not null check (char_length(description) between 3 and 300),
  amount numeric(12, 2) not null check (amount > 0),
  grant_amount numeric(12, 2) not null default 0 check (grant_amount >= 0),
  funding_source text,
  invoice_no text check (invoice_no is null or invoice_no ~ '^[A-Za-z0-9/_-]{3,40}$'),
  invoice_date date,
  payment_status public.payment_status not null default 'unpaid',
  paid_on date,
  created_by uuid references public.employees (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint grant_not_above_amount check (grant_amount <= amount),
  constraint grant_needs_source check (grant_amount = 0 or funding_source is not null),
  constraint paid_needs_date check (payment_status <> 'paid' or paid_on is not null)
);
-- Duplicate prevention: an invoice number is recorded once; an application has at most one record per kind
create unique index expenditures_invoice_idx on public.expenditures (upper(invoice_no)) where invoice_no is not null;
create unique index expenditures_application_kind_idx on public.expenditures (application_id, kind) where application_id is not null;
create index expenditures_department_idx on public.expenditures (department_id, fiscal_year);
create index expenditures_course_idx on public.expenditures (course_id);
create index expenditures_created_by_idx on public.expenditures (created_by);

-- Notifications ------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.employees (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  link text,
  dedupe_key text,
  read_at timestamptz,
  email_status public.email_status not null default 'pending',
  email_error text,
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (recipient_id, dedupe_key)
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_email_pending_idx on public.notifications (created_at) where email_status = 'pending';

-- Audit log ----------------------------------------------------------------------------

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  actor_employee_id uuid,
  actor_name text not null,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  reason text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_table_idx on public.audit_logs (table_name, record_id);

-- Settings -----------------------------------------------------------------------------

create table public.settings (
  key text primary key check (key ~ '^[a-z_]{3,50}$'),
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

insert into public.settings (key, value, description) values
  ('organisation_name', '"Silverleaf General Hospital"', 'Name shown in the app and in exported reports'),
  ('withdraw_cutoff_days', '7', 'Employees can withdraw an approved application up to this many days before the start date'),
  ('expiry_reminder_days', '60', 'Send certificate expiry reminders this many days before expiry'),
  ('upcoming_reminder_days', '3', 'Remind registered employees this many days before training starts'),
  ('approval_reminder_days', '2', 'Remind approvers about applications waiting longer than this many days');

-- updated_at triggers
create trigger departments_touch before update on public.departments for each row execute function private.touch_updated_at();
create trigger employees_touch before update on public.employees for each row execute function private.touch_updated_at();
create trigger requirements_touch before update on public.mandatory_requirements for each row execute function private.touch_updated_at();
create trigger courses_touch before update on public.courses for each row execute function private.touch_updated_at();
create trigger applications_touch before update on public.applications for each row execute function private.touch_updated_at();
create trigger records_touch before update on public.training_records for each row execute function private.touch_updated_at();
create trigger budgets_touch before update on public.budgets for each row execute function private.touch_updated_at();
create trigger expenditures_touch before update on public.expenditures for each row execute function private.touch_updated_at();
create trigger settings_touch before update on public.settings for each row execute function private.touch_updated_at();
