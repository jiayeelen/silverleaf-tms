-- Compliance, budget summaries, dashboard figures and scheduled reminders

-- Mandatory training status for every (active employee, applicable requirement) pair.
-- status: completed | expiring | expired | pending
create or replace function private.compliance_rows()
returns table (
  employee_id uuid, department_id uuid, requirement_id uuid, status text,
  completed_on date, expires_on date, due_date date, is_overdue boolean, is_registered boolean, record_id uuid
)
language sql stable security definer set search_path = '' as $$
  with params as (
    select private.today() as today, private.setting_int('expiry_reminder_days', 60) as warn_days
  ),
  applicable as (
    select e.id as employee_id, e.department_id, e.hire_date, r.id as requirement_id,
           r.validity_months, r.due_within_days, r.created_at
    from public.employees e
    cross join public.mandatory_requirements r
    where e.is_active and r.is_active
      and (r.applies_to_all
           or e.department_id = any (r.department_ids)
           or e.job_role_id = any (r.job_role_ids)
           or e.designation = any (r.designations))
  ),
  latest as (
    select distinct on (tr.employee_id, tr.requirement_id)
      tr.employee_id, tr.requirement_id, tr.id as record_id, tr.end_date, tr.certificate_expires_on
    from public.training_records tr
    where tr.attendance = 'attended' and tr.requirement_id is not null
    order by tr.employee_id, tr.requirement_id, tr.end_date desc, tr.created_at desc
  ),
  joined as (
    select a.*, l.record_id, l.end_date as completed_on,
      coalesce(l.certificate_expires_on,
        case when l.record_id is not null and a.validity_months is not null
          then (l.end_date + make_interval(months => a.validity_months))::date end) as expires_on,
      (greatest(a.hire_date, a.created_at::date) + a.due_within_days) as initial_due
    from applicable a
    left join latest l on l.employee_id = a.employee_id and l.requirement_id = a.requirement_id
  )
  select
    j.employee_id, j.department_id, j.requirement_id,
    case
      when j.record_id is null then 'pending'
      when j.expires_on is null then 'completed'
      when j.expires_on < p.today then 'expired'
      when j.expires_on <= p.today + p.warn_days then 'expiring'
      else 'completed'
    end,
    j.completed_on,
    j.expires_on,
    case when j.record_id is null then j.initial_due else j.expires_on end,
    (j.record_id is null and j.initial_due < p.today) or (j.expires_on is not null and j.expires_on < p.today),
    exists (
      select 1 from public.applications ap
      join public.courses c on c.id = ap.course_id
      where ap.employee_id = j.employee_id and c.requirement_id = j.requirement_id
        and ap.status in ('pending_ro', 'pending_hod', 'approved') and c.start_date >= p.today
    ),
    j.record_id
  from joined j, params p
$$;

-- Compliance rows the caller may see (self, team, department, or all for HR)
create or replace function public.get_compliance(p_department uuid default null)
returns table (
  employee_id uuid, employee_name text, employee_no text, designation text,
  department_id uuid, department_name text, requirement_id uuid, requirement_name text,
  status text, completed_on date, expires_on date, due_date date, is_overdue boolean, is_registered boolean
)
language sql stable security definer set search_path = '' as $$
  select c.employee_id, e.full_name, e.employee_no, e.designation, c.department_id, d.name,
         c.requirement_id, r.name, c.status, c.completed_on, c.expires_on, c.due_date, c.is_overdue, c.is_registered
  from private.compliance_rows() c
  join public.employees e on e.id = c.employee_id
  join public.departments d on d.id = c.department_id
  join public.mandatory_requirements r on r.id = c.requirement_id
  where private.current_employee_id() is not null
    and private.can_view_employee(c.employee_id)
    and (p_department is null or c.department_id = p_department)
  order by d.name, e.full_name, r.name
$$;

-- Budget position by department for a year (HR: all departments, HOD: own)
create or replace function public.budget_summary(p_year int)
returns table (
  department_id uuid, department_name text, budget numeric, approved_cost numeric, pending_cost numeric,
  actual_spend numeric, grants numeric, committed_uninvoiced numeric, remaining numeric
)
language sql stable security definer set search_path = '' as $$
  select d.id, d.name, b.budget, b.approved_cost, b.pending_cost, b.actual_spend, b.grants, b.committed_uninvoiced, b.remaining
  from public.departments d
  cross join lateral private.department_budget(d.id, p_year) b
  where private.is_hr() or d.id = any (private.hod_department_ids())
  order by d.name
$$;

-- HR / HOD dashboard figures. HODs are limited to their own departments.
create or replace function public.dashboard_stats(p_from date, p_to date, p_department uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_is_hr boolean := private.is_hr();
  v_hod uuid[] := private.hod_department_ids();
  v_depts uuid[];
  v_today date := private.today();
  v_warn int := private.setting_int('expiry_reminder_days', 60);
  v_result jsonb;
begin
  if not v_is_hr and cardinality(v_hod) = 0 then
    raise exception 'Only HR and heads of department can view dashboard figures.';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Choose a valid date range.';
  end if;
  if p_department is not null then
    if not v_is_hr and not (p_department = any (v_hod)) then
      raise exception 'You can only view your own department.';
    end if;
    v_depts := array[p_department];
  elsif v_is_hr then
    select array_agg(id) into v_depts from public.departments;
  else
    v_depts := v_hod;
  end if;
  v_depts := coalesce(v_depts, '{}');

  with
  emps as (select * from public.employees where is_active and department_id = any (v_depts)),
  recs as (
    select tr.*, e.department_id from public.training_records tr
    join public.employees e on e.id = tr.employee_id
    where e.department_id = any (v_depts) and tr.end_date between p_from and p_to
  ),
  comp as (select * from private.compliance_rows() where department_id = any (v_depts)),
  latest_cert as (
    select distinct on (tr.employee_id, coalesce(tr.requirement_id::text, tr.course_id::text, tr.title))
      tr.employee_id, tr.certificate_expires_on
    from public.training_records tr
    join emps e on e.id = tr.employee_id
    where tr.attendance = 'attended' and tr.certificate_expires_on is not null
    order by tr.employee_id, coalesce(tr.requirement_id::text, tr.course_id::text, tr.title), tr.certificate_expires_on desc
  ),
  years as (select generate_series(extract(year from p_from)::int, extract(year from p_to)::int) as y),
  budget as (
    select coalesce(sum(b.budget), 0) as budget, coalesce(sum(b.actual_spend), 0) as spend,
           coalesce(sum(b.remaining), 0) as remaining, coalesce(sum(b.committed_uninvoiced), 0) as committed,
           coalesce(sum(b.grants), 0) as grants
    from unnest(v_depts) as dep(id)
    cross join years
    cross join lateral private.department_budget(dep.id, years.y) b
  ),
  months as (
    select to_char(m, 'YYYY-MM') as month
    from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') m
  )
  select jsonb_build_object(
    'total_employees', (select count(*) from emps),
    'total_courses', (select count(*) from public.courses c
                      where c.status = 'published' and c.start_date between p_from and p_to),
    'upcoming_sessions', (select count(*) from public.courses c
                          where c.status = 'published' and c.start_date >= v_today and c.start_date <= greatest(p_to, v_today + 30)),
    'pending_approvals', (select count(*) from public.applications a
                          where a.status in ('pending_ro', 'pending_hod') and a.department_id = any (v_depts)),
    'pending_ro', (select count(*) from public.applications a
                   where a.status = 'pending_ro' and a.department_id = any (v_depts)),
    'pending_hod', (select count(*) from public.applications a
                    where a.status = 'pending_hod' and a.department_id = any (v_depts)),
    'total_training_hours', (select coalesce(sum(actual_hours), 0) from recs),
    'compliance_total', (select count(*) from comp),
    'compliance_ok', (select count(*) from comp where status in ('completed', 'expiring')),
    'compliance_rate', (select case when count(*) = 0 then null
                         else round(100.0 * count(*) filter (where status in ('completed', 'expiring')) / count(*), 1) end from comp),
    'outstanding_mandatory', (select count(*) from comp where status in ('pending', 'expired')),
    'expiring_certificates', (select count(*) from latest_cert
                              where certificate_expires_on between v_today and v_today + v_warn),
    'expired_certificates', (select count(*) from latest_cert where certificate_expires_on < v_today),
    'budget', (select budget from budget),
    'expenditure', (select spend from budget),
    'grants', (select grants from budget),
    'committed', (select committed from budget),
    'remaining_budget', (select remaining from budget),
    'attendance_rate', (select case when count(*) = 0 then null
                         else round(100.0 * count(*) filter (where attendance = 'attended') / count(*), 1) end from recs),
    'attendance_counts', (select jsonb_build_object(
                            'attended', count(*) filter (where attendance = 'attended'),
                            'absent', count(*) filter (where attendance = 'absent'),
                            'incomplete', count(*) filter (where attendance = 'incomplete')) from recs),
    'departments', (
      select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
        select jsonb_build_object(
          'id', d.id, 'name', d.name,
          'headcount', (select count(*) from emps e where e.department_id = d.id),
          'participants', (select count(distinct r.employee_id) from recs r where r.department_id = d.id and r.attendance = 'attended'),
          'hours', (select coalesce(sum(r.actual_hours), 0) from recs r where r.department_id = d.id),
          'compliance_rate', (select case when count(*) = 0 then null
                               else round(100.0 * count(*) filter (where c.status in ('completed', 'expiring')) / count(*), 1) end
                              from comp c where c.department_id = d.id)
        ) as x
        from public.departments d where d.id = any (v_depts)
      ) s
    ),
    'monthly', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'month', m.month,
        'hours', (select coalesce(sum(r.actual_hours), 0) from recs r where to_char(r.end_date, 'YYYY-MM') = m.month),
        'spend', (select coalesce(sum(x.amount - x.grant_amount), 0) from public.expenditures x
                  where x.department_id = any (v_depts)
                    and to_char(coalesce(x.invoice_date, x.created_at::date), 'YYYY-MM') = m.month)
      ) order by m.month), '[]') from months m
    ),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(cat.name, 'Uncategorised'), 'hours', t.hours) order by t.hours desc), '[]')
      from (select r.category_id, sum(r.actual_hours) as hours from recs r group by r.category_id) t
      left join public.training_categories cat on cat.id = t.category_id
    )
  ) into v_result;
  return v_result;
end $$;

-- Daily reminders. Idempotent: each reminder has a dedupe key, so running twice sends nothing new.
-- Callable by HR (button in Settings) or the service role (Vercel Cron).
create or replace function public.run_reminders() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := private.today();
  v_warn int := private.setting_int('expiry_reminder_days', 60);
  v_upcoming int := private.setting_int('upcoming_reminder_days', 3);
  v_stale int := private.setting_int('approval_reminder_days', 2);
  v_before int;
  v_after int;
  r record;
begin
  if coalesce((select auth.jwt()) ->> 'role', '') <> 'service_role' and not private.is_hr() then
    raise exception 'Only HR can run reminders.';
  end if;
  select count(*) into v_before from public.notifications;

  -- Certificates expiring soon or expired (latest certificate per employee and topic only)
  for r in
    select distinct on (tr.employee_id, coalesce(tr.requirement_id::text, tr.course_id::text, tr.title))
      tr.id, tr.employee_id, tr.title, tr.certificate_expires_on
    from public.training_records tr
    join public.employees e on e.id = tr.employee_id and e.is_active
    where tr.attendance = 'attended' and tr.certificate_expires_on is not null
    order by tr.employee_id, coalesce(tr.requirement_id::text, tr.course_id::text, tr.title), tr.certificate_expires_on desc
  loop
    if r.certificate_expires_on between v_today and v_today + v_warn then
      perform private.notify(r.employee_id, 'certificate_expiry', 'Certificate expiring soon',
        format('Your "%s" certificate expires on %s. Register for a refresher course before then.', r.title, private.fmt_date(r.certificate_expires_on)),
        '/my/training', 'cert-expiring:' || r.id || ':' || r.certificate_expires_on);
    elsif r.certificate_expires_on < v_today then
      perform private.notify(r.employee_id, 'certificate_expiry', 'Certificate expired',
        format('Your "%s" certificate expired on %s.', r.title, private.fmt_date(r.certificate_expires_on)),
        '/my/training', 'cert-expired:' || r.id || ':' || r.certificate_expires_on);
    end if;
  end loop;

  -- Upcoming confirmed training
  for r in
    select a.id, a.employee_id, c.title, c.start_date, c.start_time, c.venue
    from public.applications a join public.courses c on c.id = a.course_id
    where a.status = 'approved' and c.status = 'published' and c.start_date between v_today and v_today + v_upcoming
  loop
    perform private.notify(r.employee_id, 'upcoming_training', 'Training coming up',
      format('"%s" starts on %s at %s, %s.', r.title, private.fmt_date(r.start_date), to_char(r.start_time, 'HH24:MI'), r.venue),
      '/my/applications', 'upcoming:' || r.id);
  end loop;

  -- Outstanding mandatory training: due within 30 days, overdue, or expired
  for r in
    select c.employee_id, c.requirement_id, c.status, c.due_date, c.is_overdue, m.name
    from private.compliance_rows() c join public.mandatory_requirements m on m.id = c.requirement_id
    where c.status in ('pending', 'expired') and not c.is_registered and c.due_date <= v_today + 30
  loop
    perform private.notify(r.employee_id, 'mandatory_training',
      case when r.is_overdue then 'Mandatory training overdue' else 'Mandatory training due soon' end,
      format('"%s" is mandatory for your role and %s %s.', r.name,
        case when r.is_overdue then 'was due on' else 'is due by' end, private.fmt_date(r.due_date)),
      '/courses', 'mandatory:' || r.employee_id || ':' || r.requirement_id || ':' || r.due_date
        || case when r.is_overdue then ':overdue' else '' end);
  end loop;

  -- Applications waiting too long for a decision
  for r in
    select a.id from public.applications a
    where a.status in ('pending_ro', 'pending_hod') and a.updated_at < now() - make_interval(days => v_stale)
  loop
    perform private.notify_approver(r.id, true);
  end loop;

  select count(*) into v_after from public.notifications;
  return jsonb_build_object('created', v_after - v_before, 'ran_on', v_today);
end $$;

revoke execute on function
  public.get_compliance(uuid), public.budget_summary(int),
  public.dashboard_stats(date, date, uuid), public.run_reminders()
from public, anon;
grant execute on function
  public.get_compliance(uuid), public.budget_summary(int),
  public.dashboard_stats(date, date, uuid), public.run_reminders()
to authenticated, service_role;
