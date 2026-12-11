import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDirectory } from "@/lib/queries";
import { PageHeader, EmptyState } from "@/components/page-header";
import { dateRange, fmtHours, todaySG } from "@/lib/format";
import type { Course, TrainingRecord } from "@/lib/types";
import { AttendanceSheet } from "./sheet";

export const metadata: Metadata = { title: "Mark attendance" };

export default async function AttendanceSheetPage({ params }: PageProps<"/admin/attendance/[courseId]">) {
  await requireViewer("hr");
  const { courseId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound();
  const supabase = await createClient();
  const [{ data: course }, { data: apps }, { data: recs }, people] = await Promise.all([
    supabase.from("courses").select("*").eq("id", courseId).maybeSingle(),
    supabase.from("applications").select("id, employee_id").eq("course_id", courseId).in("status", ["approved", "completed"]),
    supabase.from("training_records").select("id, application_id, attendance, actual_hours, certificate_path").eq("course_id", courseId),
    getDirectory(supabase),
  ]);
  if (!course) notFound();
  const c = course as Course;
  const byApp = new Map(((recs ?? []) as Pick<TrainingRecord, "id" | "application_id" | "attendance" | "actual_hours" | "certificate_path">[]).map((r) => [r.application_id, r]));
  const rows = (apps ?? [])
    .map((a) => {
      const p = people.get(a.employee_id);
      const r = byApp.get(a.id);
      return { applicationId: a.id, name: p?.full_name ?? "Employee", designation: p?.designation ?? "", recordId: r?.id ?? null, attendance: r?.attendance ?? null, hours: r ? Number(r.actual_hours) : null, hasCertificate: Boolean(r?.certificate_path) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader title={`Attendance: ${c.title}`} description={`${c.code} · ${dateRange(c.start_date, c.end_date)} · ${fmtHours(c.training_hours)} in full`} />
      {c.start_date > todaySG() ? (
        <EmptyState title="This course has not started yet">You can record attendance from the first day of training.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState title="No confirmed participants" />
      ) : (
        <AttendanceSheet courseId={c.id} fullHours={Number(c.training_hours)} rows={rows} />
      )}
    </>
  );
}
