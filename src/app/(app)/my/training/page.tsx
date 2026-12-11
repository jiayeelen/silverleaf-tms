import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APPLICATION_SELECT, type AppCourse } from "@/lib/queries";
import { PageHeader, Section, Stat, EmptyState } from "@/components/page-header";
import { AttendanceBadge, ComplianceBadge, Pill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { addDays, dateRange, daysBetween, fmtDate, fmtHours, fmtTime, todaySG } from "@/lib/format";
import type { Application, ComplianceRow, TrainingRecord } from "@/lib/types";

export const metadata: Metadata = { title: "Training history" };

export default async function MyTrainingPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const me = viewer.employee.id;
  const today = todaySG();
  const [records, upcoming, compliance, settings] = await Promise.all([
    supabase.from("training_records").select("*").eq("employee_id", me).order("end_date", { ascending: false }),
    supabase.from("applications").select(APPLICATION_SELECT).eq("employee_id", me).eq("status", "approved").order("submitted_at"),
    supabase.rpc("get_compliance"),
    supabase.from("settings").select("value").eq("key", "expiry_reminder_days").maybeSingle(),
  ]);
  const recs = (records.data ?? []) as TrainingRecord[];
  const up = ((upcoming.data ?? []) as (Application & { course: AppCourse })[])
    .filter((a) => a.course.end_date >= today)
    .sort((a, b) => a.course.start_date.localeCompare(b.course.start_date));
  const comp = ((compliance.data ?? []) as ComplianceRow[]).filter((c) => c.employee_id === me);
  const warn = Number(settings.data?.value ?? 60);
  const year = today.slice(0, 4);
  const hoursThisYear = recs.filter((r) => r.end_date.startsWith(year)).reduce((s, r) => s + Number(r.actual_hours), 0);
  const totalHours = recs.reduce((s, r) => s + Number(r.actual_hours), 0);
  const certs = recs.filter((r) => r.attendance === "attended" && r.certificate_expires_on);
  const expiring = certs.filter((r) => r.certificate_expires_on! >= today && r.certificate_expires_on! <= addDays(today, warn));
  const compliant = comp.filter((c) => c.status === "completed" || c.status === "expiring").length;

  return (
    <>
      <PageHeader title="Training history" description="Your completed training, certificates and mandatory requirements." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Training hours in ${year}`} value={fmtHours(hoursThisYear)} note={`${fmtHours(totalHours)} in total`} />
        <Stat label="Upcoming training" value={up.length} />
        <Stat label="Certificates expiring soon" value={expiring.length} tone={expiring.length ? "warning" : undefined} note={`Within ${warn} days`} />
        <Stat label="Mandatory training" value={comp.length ? `${compliant} of ${comp.length}` : "None"} note="Requirements met" tone={comp.length && compliant < comp.length ? "danger" : comp.length ? "success" : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Upcoming training" description="Confirmed registrations">
          {up.length === 0 ? (
            <EmptyState title="No confirmed training coming up" action={<Button size="sm" render={<Link href="/courses" />}>Browse courses</Button>} />
          ) : (
            <ul className="divide-y">
              {up.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="grid">
                    <Link href={`/applications/${a.id}`} className="text-sm font-medium text-primary hover:underline">{a.course.title}</Link>
                    <span className="text-xs text-muted-foreground">{dateRange(a.course.start_date, a.course.end_date)}, {fmtTime(a.course.start_time)}–{fmtTime(a.course.end_time)} · {a.course.venue}</span>
                  </div>
                  <Pill tone="info">{daysBetween(today, a.course.start_date) <= 0 ? "Today" : `In ${daysBetween(today, a.course.start_date)} days`}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Mandatory training" description="Required for your department or role">
          {comp.length === 0 ? (
            <EmptyState title="No mandatory training applies to you" />
          ) : (
            <ul className="divide-y">
              {comp.map((c) => (
                <li key={c.requirement_id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="grid">
                    <span className="text-sm font-medium">{c.requirement_name}</span>
                    <span className="text-xs text-muted-foreground">
                      {c.status === "pending"
                        ? `Due by ${fmtDate(c.due_date)}${c.is_registered ? " · you are registered for a course" : ""}`
                        : c.expires_on
                          ? `Completed ${fmtDate(c.completed_on)} · ${c.status === "expired" ? "expired" : "valid until"} ${fmtDate(c.expires_on)}`
                          : `Completed ${fmtDate(c.completed_on)}`}
                    </span>
                  </div>
                  <ComplianceBadge value={c.status} overdue={c.is_overdue} />
                </li>
              ))}
            </ul>
          )}
          {comp.some((c) => c.status !== "completed" && !c.is_registered) && (
            <Button size="sm" variant="outline" className="mt-3" render={<Link href="/courses" />}>Find a course</Button>
          )}
        </Section>
      </div>

      <Section className="mt-6" title="Completed training and certificates">
        {recs.length === 0 ? (
          <EmptyState title="No training records yet">Records appear here after HR marks attendance.</EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Training records</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Training</th>
                  <th scope="col" className="hidden py-2 pr-3 font-medium md:table-cell">Dates</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Attendance</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Hours</th>
                  <th scope="col" className="hidden py-2 pr-3 font-medium md:table-cell">Certificate expiry</th>
                  <th scope="col" className="py-2 font-medium"><span className="sr-only">Download</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {recs.map((r) => {
                  const exp = r.certificate_expires_on;
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="py-2.5 pr-3"><div className="font-medium">{r.title}</div><div className="text-xs text-muted-foreground">{r.provider}</div></td>
                      <td className="hidden py-2.5 pr-3 whitespace-nowrap md:table-cell">{dateRange(r.start_date, r.end_date)}</td>
                      <td className="py-2.5 pr-3"><AttendanceBadge value={r.attendance} /></td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{fmtHours(r.actual_hours)}</td>
                      <td className="hidden py-2.5 pr-3 md:table-cell">
                        {exp ? (
                          <span className="flex flex-wrap items-center gap-2">
                            {fmtDate(exp)}
                            {exp < today ? <Pill tone="danger">Expired</Pill> : exp <= addDays(today, warn) ? <Pill tone="warning">Expiring</Pill> : null}
                          </span>
                        ) : r.attendance === "attended" ? "No expiry" : "–"}
                      </td>
                      <td className="py-2.5 text-right">
                        {r.certificate_path ? (
                          <Button size="sm" variant="outline" render={<a href={`/api/certificates/${r.id}`} />}><Download /> Certificate</Button>
                        ) : r.attendance === "attended" ? (
                          <span className="text-xs text-muted-foreground">Not uploaded yet</span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
