import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APPLICATION_SELECT, getDirectory, type AppCourse } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { todaySG } from "@/lib/format";
import type { Application } from "@/lib/types";
import { AllApplicationsTable } from "./table";

export const metadata: Metadata = { title: "All applications" };

export default async function AllApplicationsPage() {
  const viewer = await requireViewer("hr");
  const supabase = await createClient();
  const [apps, people, depts] = await Promise.all([
    supabase.from("applications").select(APPLICATION_SELECT).order("submitted_at", { ascending: false }).limit(5000),
    getDirectory(supabase),
    supabase.from("departments").select("id, name").order("name"),
  ]);
  const rows = ((apps.data ?? []) as (Application & { course: AppCourse })[]).map((a) => ({
    ...a,
    employeeName: people.get(a.employee_id)?.full_name ?? "Employee",
    roName: a.ro_id ? people.get(a.ro_id)?.full_name ?? null : null,
    hodName: a.hod_id ? people.get(a.hod_id)?.full_name ?? null : null,
  }));
  return (
    <>
      <PageHeader title="All applications" description="Every application across the hospital. HR can withdraw any active application, including after the cut-off, and record a cancellation charge." actions={<ExportMenu report="applications" />} />
      <AllApplicationsTable rows={rows} departments={depts.data ?? []} today={todaySG()} meId={viewer.employee.id} />
    </>
  );
}
