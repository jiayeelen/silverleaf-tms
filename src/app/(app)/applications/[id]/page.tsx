import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDirectory, APPLICATION_SELECT, type AppCourse } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { ApprovalSteps } from "@/components/approval-steps";
import { AppStatusBadge, Pill } from "@/components/status-badge";
import { DecisionButtons } from "@/components/decision-buttons";
import { WithdrawButton } from "@/components/withdraw-button";
import { EVENT_LABEL, APP_STATUS } from "@/lib/labels";
import { addDays, dateRange, fmtDate, fmtDateTime, fmtMoney, fmtTime, todaySG } from "@/lib/format";
import type { Application, ApplicationEvent, BudgetSummary } from "@/lib/types";

export const metadata: Metadata = { title: "Application" };

export default async function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await requireViewer();
  const supabase = await createClient();
  const { data } = await supabase.from("applications").select(APPLICATION_SELECT).eq("id", id).maybeSingle();
  if (!data) notFound();
  const app = data as Application & { course: AppCourse };
  const course = app.course;
  const me = viewer.employee.id;

  const [eventsRes, people, settings] = await Promise.all([
    supabase.from("application_events").select("*").eq("application_id", id).order("created_at"),
    getDirectory(supabase),
    supabase.from("settings").select("value").eq("key", "withdraw_cutoff_days").maybeSingle(),
  ]);
  const events = (eventsRes.data ?? []) as ApplicationEvent[];
  const applicant = people.get(app.employee_id);
  const isOwner = app.employee_id === me;
  const isRoStage = app.status === "pending_ro" && app.ro_id === me;
  const isHodStage = app.status === "pending_hod" && (app.hod_id === me || (app.hod_id === null && viewer.isHR));
  const canDecide = !isOwner && (isRoStage || isHodStage);
  const cutoff = Number(settings.data?.value ?? 7);
  const lastWithdrawDay = addDays(course.start_date, -cutoff);
  const canWithdraw = ["pending_ro", "pending_hod", "waitlisted", "approved"].includes(app.status) && course.end_date >= todaySG() && (isOwner || viewer.isHR);
  const rejectedAt = events.some((e) => e.action === "rejected_by_hod") ? "hod" : events.some((e) => e.action === "rejected_by_ro") ? "ro" : null;

  // Manpower context for approvers: who else in the team/department is away on these dates
  let awayList: { name: string; title: string; status: string }[] = [];
  let budget: BudgetSummary | null = null;
  if (canDecide) {
    const { data: overlapping } = await supabase
      .from("applications")
      .select("employee_id, status, course:courses!inner(title, start_date, end_date)")
      .neq("id", app.id)
      .eq("department_id", app.department_id)
      .in("status", ["pending_ro", "pending_hod", "approved"])
      .lte("course.start_date", course.end_date)
      .gte("course.end_date", course.start_date);
    awayList = (overlapping ?? []).map((o) => {
      const c = (Array.isArray(o.course) ? o.course[0] : o.course) as { title: string };
      return { name: people.get(o.employee_id)?.full_name ?? "Colleague", title: c.title, status: APP_STATUS[o.status as Application["status"]].label };
    });
    if (isHodStage) {
      const { data: b } = await supabase.rpc("budget_summary", { p_year: app.fiscal_year });
      budget = ((b ?? []) as BudgetSummary[]).find((x) => x.department_id === app.department_id) ?? null;
    }
  }

  return (
    <>
      <PageHeader
        title={course.title}
        description={`${applicant?.full_name ?? "Employee"}${applicant ? `, ${applicant.designation}` : ""}`}
        actions={
          <>
            {canDecide && <DecisionButtons applicationId={app.id} stage={isRoStage ? "ro" : "hod"} employee={applicant?.full_name ?? "this employee"} course={course} />}
            {canWithdraw && (
              <WithdrawButton
                applicationId={app.id}
                asHR={!isOwner && viewer.isHR}
                hrOwn={isOwner && viewer.isHR}
                approved={app.status === "approved"}
                fee={Number(course.fee)}
                lastDay={app.status === "approved" && isOwner && !viewer.isHR ? lastWithdrawDay : null}
              />
            )}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border bg-card px-4 py-3">
        <AppStatusBadge status={app.status} />
        <ApprovalSteps status={app.status} rejectedAt={rejectedAt} hasRo={events.some((e) => e.to_status === "pending_ro") || app.ro_id !== null} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Approval history</h2>
          <ol className="grid gap-0 p-4">
            {events.map((e, i) => (
              <li key={e.id} className="relative grid grid-cols-[20px_1fr] gap-3 pb-5 last:pb-0">
                {i < events.length - 1 && <span aria-hidden className="absolute top-5 left-[9px] h-full w-px bg-border" />}
                <span aria-hidden className="mt-1 size-[11px] translate-x-[4px] rounded-full border-2 border-primary bg-card" />
                <div>
                  <p className="text-sm font-medium">{EVENT_LABEL[e.action] ?? e.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.actor_name} · <time dateTime={e.created_at}>{fmtDateTime(e.created_at)}</time>
                  </p>
                  {e.comment && <p className="mt-1.5 rounded-md bg-muted px-3 py-2 text-sm">{e.comment}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <aside className="grid content-start gap-4">
          <section className="rounded-lg border bg-card">
            <dl className="divide-y text-sm">
              {[
                ["Course", <Link key="c" href={`/courses/${course.id}`} className="text-primary hover:underline">{course.code}</Link>],
                ["Dates", dateRange(course.start_date, course.end_date)],
                ["Time", `${fmtTime(course.start_time)}–${fmtTime(course.end_time)}`],
                ["Venue", course.venue],
                ["Cost to department", Number(app.cost) ? fmtMoney(app.cost) : "Free"],
                ["Budget year", String(app.fiscal_year)],
                ["Submitted", fmtDateTime(app.submitted_at)],
                ["Reporting officer", app.ro_id ? people.get(app.ro_id)?.full_name ?? "–" : "Not needed"],
                ["Head of department", app.hod_id ? people.get(app.hod_id)?.full_name ?? "–" : "HR (no HOD approver)"],
              ].map(([k, v]) => (
                <div key={k as string} className="grid grid-cols-[130px_1fr] gap-2 px-4 py-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {app.justification && <p className="border-t px-4 py-2 text-xs text-muted-foreground">Over-budget justification: {app.justification}</p>}
          </section>

          {canDecide && (
            <section className="rounded-lg border bg-card p-4">
              <h2 className="text-sm font-semibold">Manpower on these dates</h2>
              {awayList.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No one else in the department has training on these dates.</p>
              ) : (
                <ul className="mt-2 grid gap-1.5 text-sm">
                  {awayList.map((a, i) => (
                    <li key={i}>
                      <span className="font-medium">{a.name}</span> <span className="text-muted-foreground">· {a.title} ({a.status})</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {budget && (
            <section className="rounded-lg border bg-card p-4">
              <h2 className="text-sm font-semibold">{budget.department_name} budget, {app.fiscal_year}</h2>
              <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Annual budget</dt><dd className="text-right tabular-nums">{fmtMoney(budget.budget)}</dd>
                <dt className="text-muted-foreground">Spent (net of grants)</dt><dd className="text-right tabular-nums">{fmtMoney(budget.actual_spend)}</dd>
                <dt className="text-muted-foreground">Approved, not invoiced</dt><dd className="text-right tabular-nums">{fmtMoney(budget.committed_uninvoiced)}</dd>
                <dt className="font-medium">Remaining</dt><dd className="text-right font-medium tabular-nums">{fmtMoney(budget.remaining)}</dd>
                <dt className="text-muted-foreground">This application</dt><dd className="text-right tabular-nums">{fmtMoney(app.cost)}</dd>
              </dl>
              {Number(app.cost) > Number(budget.remaining) && (
                <p className="mt-3"><Pill tone="warning">Over budget: approval needs a justification</Pill></p>
              )}
            </section>
          )}
          {isOwner && app.status === "approved" && !viewer.isHR && (
            <p className="px-1 text-xs text-muted-foreground">
              You can withdraw until {fmtDate(lastWithdrawDay)} ({cutoff} days before the start). After that, contact HR.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
