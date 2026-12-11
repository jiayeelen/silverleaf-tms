import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APPLICATION_SELECT, type AppCourse } from "@/lib/queries";
import { PageHeader, Section, EmptyState } from "@/components/page-header";
import { MonthCalendar } from "@/components/month-calendar";
import { AppStatusBadge, ComplianceBadge } from "@/components/status-badge";
import { dateRange, fmtTime, todaySG } from "@/lib/format";
import type { Application, ComplianceRow, Employee } from "@/lib/types";

export const metadata: Metadata = { title: "Team schedule" };

export default async function TeamPage() {
  const viewer = await requireViewer("ro");
  const supabase = await createClient();
  const today = todaySG();
  const { data: team } = await supabase.from("employees").select("id, full_name, designation").eq("reporting_officer_id", viewer.employee.id).eq("is_active", true).order("full_name");
  const members = (team ?? []) as Pick<Employee, "id" | "full_name" | "designation">[];
  const ids = members.map((m) => m.id);
  const [apps, compliance] = await Promise.all([
    ids.length ? supabase.from("applications").select(APPLICATION_SELECT).in("employee_id", ids).in("status", ["pending_ro", "pending_hod", "approved", "waitlisted", "completed"]) : Promise.resolve({ data: [] }),
    supabase.rpc("get_compliance"),
  ]);
  const name = new Map(members.map((m) => [m.id, m.full_name]));
  const rows = ((apps.data ?? []) as (Application & { course: AppCourse })[]).filter((a) => a.course.end_date >= today || a.status !== "completed");
  const upcoming = rows.filter((a) => a.course.end_date >= today).sort((a, b) => a.course.start_date.localeCompare(b.course.start_date));
  const comp = ((compliance.data ?? []) as ComplianceRow[]).filter((c) => ids.includes(c.employee_id));

  return (
    <>
      <PageHeader title="Team schedule" description={`Training for your ${members.length} direct reports. Use it to check cover before approving.`} />
      <div className="grid grid-cols-1 gap-6">
        <MonthCalendar
          events={rows.map((a) => ({
            id: a.id,
            title: `${name.get(a.employee_id)}: ${a.course.title}`,
            start: a.course.start_date,
            end: a.course.end_date,
            startTime: a.course.start_time,
            endTime: a.course.end_time,
            href: `/applications/${a.id}`,
            tone: a.status === "approved" || a.status === "completed" ? "success" : a.status === "waitlisted" ? "muted" : "progress",
            meta: a.course.venue,
          }))}
        />
        <p className="-mt-4 text-xs text-muted-foreground">Green: confirmed. Purple: waiting for approval. Grey: on a waiting list.</p>

        <div className="grid gap-6 xl:grid-cols-2">
          <Section title="Upcoming team training">
            {upcoming.length === 0 ? (
              <EmptyState title="No upcoming training in your team" />
            ) : (
              <ul className="divide-y">
                {upcoming.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="grid">
                      <span className="text-sm font-medium">{name.get(a.employee_id)}</span>
                      <Link href={`/applications/${a.id}`} className="text-sm text-primary hover:underline">{a.course.title}</Link>
                      <span className="text-xs text-muted-foreground">{dateRange(a.course.start_date, a.course.end_date)}, {fmtTime(a.course.start_time)}–{fmtTime(a.course.end_time)}</span>
                    </div>
                    <AppStatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Team mandatory training" description="Requirements not yet met">
            {comp.filter((c) => c.status !== "completed").length === 0 ? (
              <EmptyState title="Everyone is up to date" />
            ) : (
              <ul className="divide-y">
                {comp.filter((c) => c.status !== "completed").map((c) => (
                  <li key={`${c.employee_id}-${c.requirement_id}`} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <span className="text-sm"><span className="font-medium">{c.employee_name}</span><span className="block text-xs text-muted-foreground">{c.requirement_name}</span></span>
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
