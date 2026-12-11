import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer, type Viewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APPLICATION_SELECT, type AppCourse } from "@/lib/queries";
import { readPeriod } from "@/lib/period";
import { PageHeader, Section, Stat, EmptyState } from "@/components/page-header";
import { DashboardFilters } from "@/components/dashboard-filters";
import { StatsView } from "@/components/stats-view";
import { ExportMenu } from "@/components/export-menu";
import { ApprovalSteps } from "@/components/approval-steps";
import { AppStatusBadge, ComplianceBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { addDays, dateRange, fmtDate, todaySG } from "@/lib/format";
import type { Application, ComplianceRow, DashboardStats } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const viewer = await requireViewer();
  if (viewer.isHR) return <HRDashboard viewer={viewer} sp={await searchParams} />;
  return <PersonalDashboard viewer={viewer} />;
}

async function HRDashboard({ viewer, sp }: { viewer: Viewer; sp: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient();
  const { from, to, presets } = readPeriod(sp);
  const department = typeof sp.department === "string" && /^[0-9a-f-]{36}$/i.test(sp.department) ? sp.department : undefined;
  const [stats, depts] = await Promise.all([
    supabase.rpc("dashboard_stats", { p_from: from, p_to: to, p_department: department ?? null }),
    supabase.from("departments").select("id, name").order("name"),
  ]);
  return (
    <>
      <PageHeader
        title="Training overview"
        description={`${viewer.employee.full_name.split(" ")[0]}, here is training across the hospital for ${fmtDate(from)} to ${fmtDate(to)}.`}
        actions={<ExportMenu report="dashboard" params={{ from, to, department }} label="Export summary" />}
      />
      <DashboardFilters from={from} to={to} department={department} departments={depts.data ?? []} presets={presets} />
      {stats.error ? (
        <EmptyState title="The figures could not be loaded">{stats.error.message}</EmptyState>
      ) : (
        <StatsView s={stats.data as DashboardStats} showDepartments={!department} hr />
      )}
    </>
  );
}

async function PersonalDashboard({ viewer }: { viewer: Viewer }) {
  const supabase = await createClient();
  const me = viewer.employee.id;
  const today = todaySG();
  const [apps, compliance, records, approvals, settings] = await Promise.all([
    supabase.from("applications").select(APPLICATION_SELECT).eq("employee_id", me).order("submitted_at", { ascending: false }).limit(50),
    supabase.rpc("get_compliance"),
    supabase.from("training_records").select("id, title, certificate_expires_on").eq("employee_id", me).eq("attendance", "attended").not("certificate_expires_on", "is", null),
    viewer.isApprover
      ? supabase.from("applications").select("id", { count: "exact", head: true }).or(`and(status.eq.pending_ro,ro_id.eq.${me}),and(status.eq.pending_hod,hod_id.eq.${me})`)
      : Promise.resolve({ count: 0 }),
    supabase.from("settings").select("value").eq("key", "expiry_reminder_days").maybeSingle(),
  ]);
  const all = (apps.data ?? []) as (Application & { course: AppCourse })[];
  const active = all.filter((a) => ["pending_ro", "pending_hod", "waitlisted"].includes(a.status));
  const upcoming = all.filter((a) => a.status === "approved" && a.course.end_date >= today).sort((a, b) => a.course.start_date.localeCompare(b.course.start_date));
  const comp = ((compliance.data ?? []) as ComplianceRow[]).filter((c) => c.employee_id === me);
  const outstanding = comp.filter((c) => c.status === "pending" || c.status === "expired");
  const warn = Number(settings.data?.value ?? 60);
  const latestByTitle = new Map<string, { title: string; certificate_expires_on: string }>();
  for (const r of (records.data ?? []) as { title: string; certificate_expires_on: string }[]) {
    const prev = latestByTitle.get(r.title);
    if (!prev || prev.certificate_expires_on < r.certificate_expires_on) latestByTitle.set(r.title, r);
  }
  const expiring = [...latestByTitle.values()].filter((r) => r.certificate_expires_on >= today && r.certificate_expires_on <= addDays(today, warn));

  return (
    <>
      <PageHeader
        title={`Hello, ${viewer.employee.full_name.split(" ")[0]}`}
        description={`${viewer.employee.designation}, ${viewer.employee.department?.name ?? ""}`}
        actions={<Button render={<Link href="/courses" />}>Browse courses</Button>}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Applications in progress" value={active.length} href="/my/applications" />
        <Stat label="Upcoming training" value={upcoming.length} href="/my/training" />
        <Stat label="Outstanding mandatory training" value={outstanding.length} tone={outstanding.length ? "danger" : "success"} href="/my/training" />
        <Stat label="Certificates expiring soon" value={expiring.length} tone={expiring.length ? "warning" : undefined} note={`Within ${warn} days`} href="/my/training" />
      </div>

      {viewer.isApprover && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-accent/50 px-4 py-3">
          <p className="text-sm">
            <span className="font-semibold">{approvals.count ?? 0}</span> {approvals.count === 1 ? "application is" : "applications are"} waiting for your decision.
          </p>
          <div className="flex gap-2">
            <Button size="sm" render={<Link href="/approvals" />}>Open approvals</Button>
            {viewer.isRO && <Button size="sm" variant="outline" render={<Link href="/team" />}>Team schedule</Button>}
            {viewer.isHOD && <Button size="sm" variant="outline" render={<Link href="/department" />}>Department figures</Button>}
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Applications in progress" actions={<Button size="sm" variant="ghost" render={<Link href="/my/applications" />}>See all</Button>}>
          {active.length === 0 ? (
            <EmptyState title="Nothing in progress">Applications you submit show their approval progress here.</EmptyState>
          ) : (
            <ul className="divide-y">
              {active.map((a) => (
                <li key={a.id} className="grid gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/applications/${a.id}`} className="text-sm font-medium text-primary hover:underline">{a.course.title}</Link>
                    <AppStatusBadge status={a.status} />
                  </div>
                  <ApprovalSteps status={a.status} hasRo={a.ro_id !== null} />
                </li>
              ))}
            </ul>
          )}
        </Section>
        <div className="grid content-start gap-6">
          <Section title="Upcoming training">
            {upcoming.length === 0 ? (
              <EmptyState title="No confirmed training coming up" />
            ) : (
              <ul className="divide-y">
                {upcoming.slice(0, 5).map((a) => (
                  <li key={a.id} className="py-2 first:pt-0 last:pb-0">
                    <Link href={`/applications/${a.id}`} className="text-sm font-medium text-primary hover:underline">{a.course.title}</Link>
                    <p className="text-xs text-muted-foreground">{dateRange(a.course.start_date, a.course.end_date)} · {a.course.venue}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Mandatory training">
            {comp.length === 0 ? (
              <p className="text-sm text-muted-foreground">No mandatory training applies to your role.</p>
            ) : (
              <ul className="divide-y">
                {comp.map((c) => (
                  <li key={c.requirement_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <span className="text-sm">{c.requirement_name}<span className="block text-xs text-muted-foreground">{c.status === "pending" ? `Due ${fmtDate(c.due_date)}` : c.expires_on ? `Valid until ${fmtDate(c.expires_on)}` : "Completed"}</span></span>
                    <ComplianceBadge value={c.status} overdue={c.is_overdue} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
