-- Application workflow, waiting list, attendance and certificates.
-- Lock order everywhere: course row first, then application rows. This prevents deadlocks
-- and makes seat allocation safe when many people apply at the same moment.

-- Internal helpers ------------------------------------------------------------------------

create or replace function private.me() returns public.employees
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.employees;
begin
  select * into v_me from public.employees e where e.user_id = (select auth.uid()) and e.is_active;
  if not found then
    raise exception 'Your sign-in is not linked to an active employee record. Contact HR.';
  end if;
  return v_me;
end $$;

create or replace function private.fmt_date(p date) returns text
language sql immutable set search_path = '' as $$
  select to_char(p, 'FMDD Mon YYYY')
$$;

create or replace function private.notify(
  p_recipient uuid, p_kind text, p_title text, p_body text, p_link text, p_dedupe text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_id, kind, title, body, link, dedupe_key)
  select p_recipient, p_kind, p_title, p_body, p_link, p_dedupe
  where p_recipient is not null
  on conflict (recipient_id, dedupe_key) do nothing
$$;

create or replace function private.notify_hr(
  p_kind text, p_title text, p_body text, p_link text, p_dedupe text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_id, kind, title, body, link, dedupe_key)
  select e.id, p_kind, p_title, p_body, p_link, p_dedupe
  from public.employees e where e.is_hr_admin and e.is_active
  on conflict (recipient_id, dedupe_key) do nothing
$$;

create or replace function private.log_event(
  p_app uuid, p_actor uuid, p_action text, p_from public.app_status, p_to public.app_status, p_comment text
) returns void
language sql security definer set search_path = '' as $$
  insert into public.application_events (application_id, actor_id, actor_name, action, from_status, to_status, comment)
  values (
    p_app, p_actor,
    coalesce((select e.full_name from public.employees e where e.id = p_actor), 'System'),
    p_action, p_from, p_to, nullif(trim(p_comment), '')
  )
$$;

-- Title of an active course that overlaps p_course for this employee, or null
create or replace function private.clashing_course(p_employee uuid, p_course uuid, p_exclude_app uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select o.title
  from public.applications a
  join public.courses o on o.id = a.course_id
  join public.courses c on c.id = p_course
  where a.employee_id = p_employee
    and a.id is distinct from p_exclude_app
    and a.status in ('pending_ro', 'pending_hod', 'approved')
    and o.id <> c.id
    and o.status <> 'cancelled'
    and o.start_date <= c.end_date and c.start_date <= o.end_date
    and o.start_time < c.end_time and c.start_time < o.end_time
  order by o.start_date
  limit 1
$$;

-- Approvers for an employee right now. RO stage is skipped if there is no active RO.
-- HOD stage falls to HR when there is no active HOD or the applicant is the HOD.
create or replace function private.resolve_approvers(p_employee uuid, out ro uuid, out hod uuid)
language sql stable security definer set search_path = '' as $$
  select
    case when r.is_active then r.id end,
    case when h.is_active and h.id <> e.id then h.id end
  from public.employees e
  join public.departments d on d.id = e.department_id
  left join public.employees r on r.id = e.reporting_officer_id
  left join public.employees h on h.id = d.hod_id
  where e.id = p_employee
$$;

create or replace function private.recount_seats(p_course uuid) returns int
language sql security definer set search_path = '' as $$
  update public.courses c
  set seats_taken = (select count(*) from public.applications a where a.course_id = c.id and a.holds_seat)
  where c.id = p_course
  returning c.seats_taken
$$;

-- Tell whoever must act next about an application in a pending state
create or replace function private.notify_approver(p_app uuid, p_reminder boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
  v_title text := case when p_reminder then 'Reminder: training application waiting for you' else 'Training application to review' end;
  v_suffix text := case when p_reminder then ':reminder' else '' end;
begin
  select a.id, a.status, a.ro_id, a.hod_id, e.full_name, c.title
  into v
  from public.applications a
  join public.employees e on e.id = a.employee_id
  join public.courses c on c.id = a.course_id
  where a.id = p_app;

  if v.status = 'pending_ro' then
    perform private.notify(v.ro_id, 'approval_needed', v_title,
      format('%s applied for "%s" and needs your approval.', v.full_name, v.title),
      '/approvals', 'approval:' || v.id || ':ro' || v_suffix);
  elsif v.status = 'pending_hod' then
    if v.hod_id is not null then
      perform private.notify(v.hod_id, 'approval_needed', v_title,
        format('%s''s application for "%s" is waiting for head of department approval.', v.full_name, v.title),
        '/approvals', 'approval:' || v.id || ':hod' || v_suffix);
    else
      perform private.notify_hr('approval_needed', v_title,
        format('%s''s application for "%s" has no head of department approver and needs HR approval.', v.full_name, v.title),
        '/approvals', 'approval:' || v.id || ':hod' || v_suffix);
    end if;
  end if;
end $$;

-- Department budget position for a fiscal year
create or replace function private.department_budget(p_department uuid, p_year int)
returns table (
  budget numeric, approved_cost numeric, pending_cost numeric, actual_spend numeric,
  grants numeric, committed_uninvoiced numeric, remaining numeric
)
language sql stable security definer set search_path = '' as $$
  with b as (
    select coalesce((select amount from public.budgets where department_id = p_department and fiscal_year = p_year), 0) as budget
  ),
  apps as (
    select a.*,
      exists (
        select 1 from public.expenditures x
        where x.kind = 'course_fee'
          and (x.application_id = a.id
               or (x.application_id is null and x.course_id = a.course_id and x.department_id = a.department_id))
      ) as invoiced
    from public.applications a
    where a.department_id = p_department and a.fiscal_year = p_year
  ),
  spend as (
    select coalesce(sum(amount), 0) as gross, coalesce(sum(grant_amount), 0) as grants
    from public.expenditures where department_id = p_department and fiscal_year = p_year
  )
  select
    b.budget,
    (select coalesce(sum(cost), 0) from apps where status in ('approved', 'completed')),
    (select coalesce(sum(cost), 0) from apps where status in ('pending_ro', 'pending_hod')),
    spend.gross - spend.grants,
    spend.grants,
    (select coalesce(sum(cost), 0) from apps where status in ('approved', 'completed') and not invoiced),
    b.budget - (spend.gross - spend.grants)
      - (select coalesce(sum(cost), 0) from apps where status in ('approved', 'completed') and not invoiced)
  from b, spend
$$;

-- Promote waitlisted applications into free seats, oldest first (FIFO).
-- Skips (but keeps on the list) anyone who is inactive or now has a schedule clash.
create or replace function private.promote_waitlist(p_course uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_course public.courses;
  r record;
  v_promoted int := 0;
  v_ro uuid;
  v_hod uuid;
  v_status public.app_status;
  v_clash text;
begin
  select * into v_course from public.courses where id = p_course for update;
  if not found or v_course.status <> 'published' or v_course.start_date <= private.today() then
    return 0;
  end if;

  for r in
    select a.id, a.employee_id, e.is_active
    from public.applications a
    join public.employees e on e.id = a.employee_id
    where a.course_id = p_course and a.status = 'waitlisted'
    order by a.waitlisted_at, a.submitted_at, a.id
    for update of a
  loop
    exit when v_course.seats_taken >= v_course.max_participants;
    continue when not r.is_active;

    v_clash := private.clashing_course(r.employee_id, p_course, r.id);
    if v_clash is not null then
      perform private.notify(r.employee_id, 'waitlist', 'Waiting list seat passed on',
        format('A seat opened on "%s", but it clashes with "%s", so it went to the next person. You stay on the waiting list.', v_course.title, v_clash),
        '/my/applications', 'waitlist-skip:' || r.id || ':' || v_course.seats_taken);
      continue;
    end if;

    select x.ro, x.hod into v_ro, v_hod from private.resolve_approvers(r.employee_id) x;
    v_status := case when v_ro is null then 'pending_hod' else 'pending_ro' end;

    update public.applications
    set status = v_status, holds_seat = true, ro_id = v_ro, hod_id = v_hod
    where id = r.id;
    v_course.seats_taken := private.recount_seats(p_course);

    perform private.log_event(r.id, null, 'promoted_from_waitlist', 'waitlisted', v_status,
      'A seat became available and was allocated in waiting list order.');
    perform private.notify(r.employee_id, 'waitlist', 'A seat is now available',
      format('A seat opened on "%s" and has been held for you. Your application now goes for approval.', v_course.title),
      '/my/applications', 'waitlist-promoted:' || r.id);
    perform private.notify_approver(r.id);
    v_promoted := v_promoted + 1;
  end loop;
  return v_promoted;
end $$;

-- When HR raises the class size, fill the new seats from the waiting list
create or replace function private.on_course_capacity_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.max_participants > old.max_participants and new.status = 'published' then
    perform private.promote_waitlist(new.id);
  end if;
  return null;
end $$;
create trigger courses_capacity_change after update of max_participants on public.courses
  for each row execute function private.on_course_capacity_change();

-- Public workflow API ------------------------------------------------------------------------

create or replace function public.apply_for_course(p_course_id uuid) returns public.applications
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_course public.courses;
  v_app public.applications;
  v_ro uuid;
  v_hod uuid;
  v_clash text;
  v_today date := private.today();
  v_position int;
begin
  select * into v_course from public.courses where id = p_course_id for update;
  if not found or v_course.status <> 'published' then
    raise exception 'This course is not open for applications.';
  end if;
  if v_course.start_date <= v_today then
    raise exception 'This course has already started.';
  end if;
  if v_course.registration_deadline < v_today then
    raise exception 'Registration closed on %.', private.fmt_date(v_course.registration_deadline);
  end if;
  if cardinality(v_course.target_department_ids) > 0
     and not (v_me.department_id = any (v_course.target_department_ids)) then
    raise exception 'This course is only open to selected departments.';
  end if;
  if cardinality(v_course.target_job_role_ids) > 0
     and (v_me.job_role_id is null or not (v_me.job_role_id = any (v_course.target_job_role_ids))) then
    raise exception 'This course is only open to selected job roles.';
  end if;
  if exists (
    select 1 from public.applications a
    where a.course_id = p_course_id and a.employee_id = v_me.id
      and a.status in ('pending_ro', 'pending_hod', 'approved', 'waitlisted', 'completed')
  ) then
    raise exception 'You already have an active application for this course.';
  end if;
  v_clash := private.clashing_course(v_me.id, p_course_id, null);
  if v_clash is not null then
    raise exception 'This course clashes with "%", which you have already applied for.', v_clash;
  end if;

  select x.ro, x.hod into v_ro, v_hod from private.resolve_approvers(v_me.id) x;

  if v_course.seats_taken < v_course.max_participants then
    insert into public.applications (course_id, employee_id, department_id, status, holds_seat, ro_id, hod_id, cost, fiscal_year)
    values (p_course_id, v_me.id, v_me.department_id,
            case when v_ro is null then 'pending_hod'::public.app_status else 'pending_ro'::public.app_status end,
            true, v_ro, v_hod, v_course.fee, extract(year from v_course.start_date)::int)
    returning * into v_app;
    perform private.recount_seats(p_course_id);
    perform private.log_event(v_app.id, v_me.id, 'submitted', null, v_app.status, null);
    perform private.notify(v_me.id, 'application_status', 'Application submitted',
      format('Your application for "%s" is waiting for approval. A seat is held for you.', v_course.title),
      '/my/applications', 'submitted:' || v_app.id);
    perform private.notify_approver(v_app.id);
  else
    insert into public.applications (course_id, employee_id, department_id, status, holds_seat, ro_id, hod_id, cost, fiscal_year, waitlisted_at)
    values (p_course_id, v_me.id, v_me.department_id, 'waitlisted', false, v_ro, v_hod, v_course.fee,
            extract(year from v_course.start_date)::int, clock_timestamp())
    returning * into v_app;
    select count(*) into v_position from public.applications
    where course_id = p_course_id and status = 'waitlisted' and waitlisted_at <= v_app.waitlisted_at;
    perform private.log_event(v_app.id, v_me.id, 'waitlisted', null, 'waitlisted',
      format('Course full. Waiting list position %s.', v_position));
    perform private.notify(v_me.id, 'waitlist', 'Added to the waiting list',
      format('"%s" is full. You are number %s on the waiting list and will be told if a seat opens.', v_course.title, v_position),
      '/my/applications', 'waitlisted:' || v_app.id);
  end if;
  return v_app;
exception
  when unique_violation then
    raise exception 'You already have an active application for this course.';
end $$;

create or replace function public.decide_application(
  p_application_id uuid, p_decision text, p_comment text default null, p_justification text default null
) returns public.applications
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_course_id uuid;
  v_course public.courses;
  v_app public.applications;
  v_from public.app_status;
  v_final boolean;
  v_budget record;
begin
  if p_decision not in ('approve', 'reject') then
    raise exception 'Choose approve or reject.';
  end if;
  select course_id into v_course_id from public.applications where id = p_application_id;
  if not found then raise exception 'Application not found.'; end if;
  select * into v_course from public.courses where id = v_course_id for update;
  select * into v_app from public.applications where id = p_application_id for update;
  v_from := v_app.status;

  if v_app.employee_id = v_me.id then
    raise exception 'You cannot decide on your own application.';
  end if;
  if v_app.status = 'pending_ro' then
    if v_app.ro_id is distinct from v_me.id then
      raise exception 'Only the reporting officer can decide at this stage.';
    end if;
  elsif v_app.status = 'pending_hod' then
    if v_app.hod_id is null then
      if not v_me.is_hr_admin then
        raise exception 'Only HR can decide on this application because the department has no head of department approver.';
      end if;
    elsif v_app.hod_id <> v_me.id then
      raise exception 'Only the head of department can decide at this stage.';
    end if;
  else
    raise exception 'This application is no longer waiting for a decision.';
  end if;

  if p_decision = 'reject' then
    if char_length(coalesce(trim(p_comment), '')) < 3 then
      raise exception 'Give a reason for rejecting this application.';
    end if;
    update public.applications
    set status = 'rejected', holds_seat = false, decided_at = now()
    where id = v_app.id returning * into v_app;
    perform private.log_event(v_app.id, v_me.id,
      case when v_from = 'pending_ro' then 'rejected_by_ro' else 'rejected_by_hod' end,
      v_from, 'rejected', p_comment);
    perform private.notify(v_app.employee_id, 'application_status', 'Application rejected',
      format('Your application for "%s" was rejected. Reason: %s', v_course.title, trim(p_comment)),
      '/my/applications', 'rejected:' || v_app.id);
    perform private.recount_seats(v_course.id);
    perform private.promote_waitlist(v_course.id);
    return v_app;
  end if;

  -- approve
  if v_course.status <> 'published' then
    raise exception 'This course is no longer running.';
  end if;
  if v_course.start_date <= private.today() then
    raise exception 'This course has already started, so the application can no longer be approved.';
  end if;

  -- RO approval is final when the RO is also the HOD approver
  v_final := v_app.status = 'pending_hod' or (v_app.hod_id is not null and v_app.ro_id = v_app.hod_id);

  if not v_final then
    update public.applications set status = 'pending_hod' where id = v_app.id returning * into v_app;
    perform private.log_event(v_app.id, v_me.id, 'approved_by_ro', v_from, 'pending_hod', p_comment);
    perform private.notify(v_app.employee_id, 'application_status', 'Approved by your reporting officer',
      format('Your application for "%s" is now waiting for head of department approval.', v_course.title),
      '/my/applications', 'ro-approved:' || v_app.id);
    perform private.notify_approver(v_app.id);
    return v_app;
  end if;

  select * into v_budget from private.department_budget(v_app.department_id, v_app.fiscal_year);
  if v_app.cost > 0 and v_app.cost > v_budget.remaining
     and char_length(coalesce(trim(p_justification), '')) < 10 then
    raise exception 'Approving this costs S$% but only S$% of the department''s % budget remains. Add a justification of at least 10 characters to approve over budget.',
      to_char(v_app.cost, 'FM999,999,990.00'), to_char(greatest(v_budget.remaining, 0), 'FM999,999,990.00'), v_app.fiscal_year
      using hint = 'budget_justification_required';
  end if;

  update public.applications
  set status = 'approved', decided_at = now(),
      justification = case when v_app.cost > v_budget.remaining then nullif(trim(p_justification), '') end
  where id = v_app.id returning * into v_app;
  perform private.log_event(v_app.id, v_me.id,
    case when v_from = 'pending_ro' then 'approved_by_ro_and_hod' else 'approved_by_hod' end,
    v_from, 'approved',
    concat_ws(' ', nullif(trim(p_comment), ''),
      case when v_app.justification is not null then 'Over-budget justification: ' || v_app.justification end));
  perform private.notify(v_app.employee_id, 'application_status', 'Registration confirmed',
    format('Your place on "%s" (%s) is confirmed.', v_course.title, private.fmt_date(v_course.start_date)),
    '/my/applications', 'approved:' || v_app.id);
  return v_app;
end $$;

create or replace function public.withdraw_application(
  p_application_id uuid, p_reason text default null, p_cancellation_charge numeric default 0
) returns public.applications
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_course_id uuid;
  v_course public.courses;
  v_app public.applications;
  v_from public.app_status;
  v_cutoff int := private.setting_int('withdraw_cutoff_days', 7);
  v_is_owner boolean;
  v_charge numeric := coalesce(p_cancellation_charge, 0);
  v_name text;
begin
  select course_id into v_course_id from public.applications where id = p_application_id;
  if not found then raise exception 'Application not found.'; end if;
  select * into v_course from public.courses where id = v_course_id for update;
  select * into v_app from public.applications where id = p_application_id for update;
  v_from := v_app.status;
  v_is_owner := v_app.employee_id = v_me.id;

  if not v_is_owner and not v_me.is_hr_admin then
    raise exception 'You can only withdraw your own applications.';
  end if;
  if v_app.status not in ('pending_ro', 'pending_hod', 'waitlisted', 'approved') then
    raise exception 'This application can no longer be withdrawn.';
  end if;
  if v_course.end_date < private.today() then
    raise exception 'This training has already ended.';
  end if;
  if not v_me.is_hr_admin and v_app.status = 'approved'
     and private.today() > v_course.start_date - v_cutoff then
    raise exception 'Approved applications can be withdrawn up to % days before the start date (last day: %). Contact HR to withdraw now.',
      v_cutoff, private.fmt_date(v_course.start_date - v_cutoff);
  end if;
  if not v_is_owner and char_length(coalesce(trim(p_reason), '')) < 3 then
    raise exception 'Give a reason for withdrawing this employee.';
  end if;
  if v_charge < 0 then
    raise exception 'The cancellation charge cannot be negative.';
  end if;
  if v_charge > 0 then
    if not v_me.is_hr_admin then
      raise exception 'Only HR can record a cancellation charge.';
    end if;
    if v_app.status <> 'approved' then
      raise exception 'A cancellation charge only applies to confirmed registrations.';
    end if;
    if v_charge > v_course.fee then
      raise exception 'The cancellation charge cannot be more than the course fee (S$%).', to_char(v_course.fee, 'FM999,999,990.00');
    end if;
  end if;

  update public.applications
  set status = 'withdrawn', holds_seat = false, decided_at = now()
  where id = v_app.id returning * into v_app;

  if v_charge > 0 then
    select full_name into v_name from public.employees where id = v_app.employee_id;
    insert into public.expenditures (department_id, fiscal_year, kind, course_id, application_id, description, amount, created_by)
    values (v_app.department_id, v_app.fiscal_year, 'cancellation_charge', v_course.id, v_app.id,
            format('Cancellation charge: %s (%s)', v_course.title, v_name), v_charge, v_me.id);
  end if;

  perform private.log_event(v_app.id, v_me.id,
    case when v_is_owner then 'withdrawn' else 'withdrawn_by_hr' end, v_from, 'withdrawn',
    concat_ws(' ', nullif(trim(p_reason), ''),
      case when v_charge > 0 then format('Cancellation charge S$%s recorded.', to_char(v_charge, 'FM999,999,990.00')) end));
  if not v_is_owner then
    perform private.notify(v_app.employee_id, 'application_status', 'Application withdrawn by HR',
      format('HR withdrew your application for "%s". Reason: %s', v_course.title, trim(p_reason)),
      '/my/applications', 'withdrawn:' || v_app.id);
  end if;
  perform private.recount_seats(v_course.id);
  perform private.promote_waitlist(v_course.id);
  return v_app;
end $$;

create or replace function public.cancel_course(p_course_id uuid, p_reason text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_course public.courses;
  r record;
  v_count int := 0;
begin
  if not v_me.is_hr_admin then raise exception 'Only HR can cancel courses.'; end if;
  if char_length(coalesce(trim(p_reason), '')) < 3 then
    raise exception 'Give a reason for cancelling this course.';
  end if;
  select * into v_course from public.courses where id = p_course_id for update;
  if not found then raise exception 'Course not found.'; end if;
  if v_course.status = 'cancelled' then raise exception 'This course is already cancelled.'; end if;
  if v_course.end_date < private.today() then raise exception 'This course has already ended.'; end if;

  perform set_config('app.via_rpc', 'cancel_course', true);
  update public.courses set status = 'cancelled', cancelled_reason = trim(p_reason) where id = p_course_id;
  perform set_config('app.via_rpc', '', true);

  for r in
    select a.id, a.employee_id, a.status from public.applications a
    where a.course_id = p_course_id and a.status in ('pending_ro', 'pending_hod', 'approved', 'waitlisted')
    for update
  loop
    update public.applications set status = 'withdrawn', holds_seat = false, decided_at = now() where id = r.id;
    perform private.log_event(r.id, v_me.id, 'course_cancelled', r.status, 'withdrawn', p_reason);
    perform private.notify(r.employee_id, 'training_cancelled', 'Training cancelled',
      format('"%s" on %s has been cancelled. Reason: %s', v_course.title, private.fmt_date(v_course.start_date), trim(p_reason)),
      '/my/applications', 'cancelled:' || r.id);
    v_count := v_count + 1;
  end loop;
  perform private.recount_seats(p_course_id);
  return v_count;
end $$;

-- Attendance: p_entries = [{"application_id": uuid, "attendance": "attended|absent|incomplete", "actual_hours": number|null}]
create or replace function public.record_attendance(p_course_id uuid, p_entries jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_course public.courses;
  e record;
  v_app public.applications;
  v_hours numeric;
  v_issued date;
  v_expires date;
  v_count int := 0;
begin
  if not v_me.is_hr_admin then raise exception 'Only HR can record attendance.'; end if;
  select * into v_course from public.courses where id = p_course_id for update;
  if not found then raise exception 'Course not found.'; end if;
  if v_course.start_date > private.today() then
    raise exception 'Attendance can only be recorded once the training has started (%).', private.fmt_date(v_course.start_date);
  end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) = 0 then
    raise exception 'Select at least one participant.';
  end if;

  for e in select * from jsonb_to_recordset(p_entries) as x(application_id uuid, attendance public.attendance_status, actual_hours numeric)
  loop
    if e.attendance is null then raise exception 'Choose an attendance status for every selected participant.'; end if;
    select * into v_app from public.applications
    where id = e.application_id and course_id = p_course_id and status in ('approved', 'completed')
    for update;
    if not found then
      raise exception 'One of the selected people is not a confirmed participant of this course.';
    end if;

    v_hours := case
      when e.attendance = 'absent' then 0
      when e.attendance = 'attended' then coalesce(e.actual_hours, v_course.training_hours)
      else coalesce(e.actual_hours, 0)
    end;
    if v_hours < 0 or v_hours > v_course.training_hours then
      raise exception 'Actual hours must be between 0 and % for this course.', v_course.training_hours;
    end if;
    if e.attendance = 'incomplete' and v_hours >= v_course.training_hours then
      raise exception 'Incomplete attendance must have fewer hours than the full % hours.', v_course.training_hours;
    end if;

    v_issued := case when e.attendance = 'attended' then v_course.end_date end;
    v_expires := case when e.attendance = 'attended' and v_course.certificate_validity_months is not null
      then (v_course.end_date + make_interval(months => v_course.certificate_validity_months))::date end;

    insert into public.training_records (employee_id, application_id, course_id, requirement_id, category_id, title, provider,
      start_date, end_date, attendance, actual_hours, certificate_issued_on, certificate_expires_on, recorded_by)
    values (v_app.employee_id, v_app.id, v_course.id, v_course.requirement_id, v_course.category_id, v_course.title, v_course.provider,
      v_course.start_date, v_course.end_date, e.attendance, v_hours, v_issued, v_expires, v_me.id)
    on conflict (application_id) do update set
      attendance = excluded.attendance,
      actual_hours = excluded.actual_hours,
      certificate_issued_on = case when excluded.attendance = 'attended'
        then coalesce(public.training_records.certificate_issued_on, excluded.certificate_issued_on) end,
      certificate_expires_on = case when excluded.attendance = 'attended'
        then coalesce(public.training_records.certificate_expires_on, excluded.certificate_expires_on) end,
      recorded_by = excluded.recorded_by;

    update public.applications
    set status = case when e.attendance = 'attended' then 'completed'::public.app_status else 'approved'::public.app_status end
    where id = v_app.id and status is distinct from
      case when e.attendance = 'attended' then 'completed'::public.app_status else 'approved'::public.app_status end;
    perform private.log_event(v_app.id, v_me.id, 'attendance_recorded', v_app.status,
      case when e.attendance = 'attended' then 'completed'::public.app_status else 'approved'::public.app_status end,
      format('%s, %s hours', initcap(e.attendance::text), v_hours));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- HR correction of a training record, with a mandatory reason kept in the audit log
create or replace function public.correct_training_record(
  p_record_id uuid, p_attendance public.attendance_status, p_actual_hours numeric,
  p_certificate_issued_on date, p_certificate_expires_on date, p_remarks text, p_reason text
) returns public.training_records
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_rec public.training_records;
  v_max numeric;
begin
  if not v_me.is_hr_admin then raise exception 'Only HR can correct training records.'; end if;
  if char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'Give a reason for the correction (at least 5 characters).';
  end if;
  select * into v_rec from public.training_records where id = p_record_id for update;
  if not found then raise exception 'Training record not found.'; end if;
  select training_hours into v_max from public.courses where id = v_rec.course_id;
  if p_attendance = 'absent' and coalesce(p_actual_hours, 0) <> 0 then
    raise exception 'An absent record must have 0 hours.';
  end if;
  if p_actual_hours < 0 or (v_max is not null and p_actual_hours > v_max) then
    raise exception 'Actual hours must be between 0 and %.', coalesce(v_max, 500);
  end if;

  perform set_config('app.audit_reason', trim(p_reason), true);
  update public.training_records set
    attendance = p_attendance,
    actual_hours = coalesce(p_actual_hours, 0),
    certificate_issued_on = p_certificate_issued_on,
    certificate_expires_on = p_certificate_expires_on,
    remarks = nullif(trim(p_remarks), ''),
    recorded_by = v_me.id
  where id = p_record_id returning * into v_rec;
  perform set_config('app.audit_reason', '', true);

  if v_rec.application_id is not null then
    update public.applications
    set status = case when p_attendance = 'attended' then 'completed'::public.app_status else 'approved'::public.app_status end
    where id = v_rec.application_id and status in ('approved', 'completed');
    perform private.log_event(v_rec.application_id, v_me.id, 'record_corrected', null, null, trim(p_reason));
  end if;
  return v_rec;
end $$;

-- HR adds a record for training done outside the system (e.g. before joining)
create or replace function public.create_training_record(
  p_employee_id uuid, p_title text, p_provider text, p_category_id uuid, p_requirement_id uuid,
  p_start_date date, p_end_date date, p_actual_hours numeric,
  p_certificate_issued_on date, p_certificate_expires_on date, p_remarks text
) returns public.training_records
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_rec public.training_records;
begin
  if not v_me.is_hr_admin then raise exception 'Only HR can add training records.'; end if;
  if p_end_date > private.today() then raise exception 'A training record cannot end in the future.'; end if;
  insert into public.training_records (employee_id, requirement_id, category_id, title, provider, start_date, end_date,
    attendance, actual_hours, certificate_issued_on, certificate_expires_on, remarks, recorded_by)
  values (p_employee_id, p_requirement_id, p_category_id, trim(p_title), nullif(trim(p_provider), ''), p_start_date, p_end_date,
    'attended', coalesce(p_actual_hours, 0), p_certificate_issued_on, p_certificate_expires_on, nullif(trim(p_remarks), ''), v_me.id)
  returning * into v_rec;
  return v_rec;
end $$;

-- Link an uploaded PDF (already in the private bucket) to a record
create or replace function public.set_certificate(p_record_id uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.employees := private.me();
  v_rec public.training_records;
  v_old text;
begin
  if not v_me.is_hr_admin then raise exception 'Only HR can upload certificates.'; end if;
  select * into v_rec from public.training_records where id = p_record_id for update;
  if not found then raise exception 'Training record not found.'; end if;
  if v_rec.attendance <> 'attended' then
    raise exception 'Certificates can only be attached to attended training.';
  end if;
  if p_path !~ ('^' || v_rec.employee_id::text || '/' || v_rec.id::text || '-[a-z0-9]{8,40}\.pdf$') then
    raise exception 'Invalid certificate file path.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'certificates' and o.name = p_path) then
    raise exception 'The uploaded file was not found. Upload it again.';
  end if;
  v_old := v_rec.certificate_path;
  update public.training_records
  set certificate_path = p_path, certificate_issued_on = coalesce(certificate_issued_on, end_date)
  where id = p_record_id;
  perform private.notify(v_rec.employee_id, 'certificate', 'Certificate available',
    format('Your certificate for "%s" is ready to download.', v_rec.title),
    '/my/training', 'certificate:' || p_path);
  return v_old;
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns int
language sql security definer set search_path = '' as $$
  with u as (
    update public.notifications set read_at = now()
    where recipient_id = private.current_employee_id() and read_at is null
      and (p_ids is null or id = any (p_ids))
    returning 1
  )
  select count(*)::int from u
$$;

create or replace function public.clear_password_flag() returns void
language sql security definer set search_path = '' as $$
  update public.employees set must_change_password = false
  where user_id = (select auth.uid()) and must_change_password
$$;

-- Names of colleagues (no contact details) so people can see who approved what
create or replace function public.directory()
returns table (id uuid, full_name text, designation text, department_id uuid, is_active boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.full_name, e.designation, e.department_id, e.is_active
  from public.employees e
  where private.current_employee_id() is not null
  order by e.full_name
$$;

-- 1-based position on the waiting list, in the order seats are offered
create or replace function public.waitlist_position(p_application_id uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int
  from public.applications a
  join public.applications w on w.course_id = a.course_id and w.status = 'waitlisted'
  where a.id = p_application_id and a.status = 'waitlisted'
    and private.can_view_employee(a.employee_id)
    and (w.waitlisted_at, w.submitted_at, w.id) <= (a.waitlisted_at, a.submitted_at, a.id)
$$;

revoke execute on function
  public.waitlist_position(uuid),
  public.apply_for_course(uuid),
  public.decide_application(uuid, text, text, text),
  public.withdraw_application(uuid, text, numeric),
  public.cancel_course(uuid, text),
  public.record_attendance(uuid, jsonb),
  public.correct_training_record(uuid, public.attendance_status, numeric, date, date, text, text),
  public.create_training_record(uuid, text, text, uuid, uuid, date, date, numeric, date, date, text),
  public.set_certificate(uuid, text),
  public.mark_notifications_read(uuid[]),
  public.clear_password_flag(),
  public.directory()
from public, anon;
grant execute on function
  public.waitlist_position(uuid),
  public.apply_for_course(uuid),
  public.decide_application(uuid, text, text, text),
  public.withdraw_application(uuid, text, numeric),
  public.cancel_course(uuid, text),
  public.record_attendance(uuid, jsonb),
  public.correct_training_record(uuid, public.attendance_status, numeric, date, date, text, text),
  public.create_training_record(uuid, text, text, uuid, uuid, date, date, numeric, date, date, text),
  public.set_certificate(uuid, text),
  public.mark_notifications_read(uuid[]),
  public.clear_password_flag(),
  public.directory()
to authenticated;
