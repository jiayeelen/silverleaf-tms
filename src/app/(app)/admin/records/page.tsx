import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import type { TrainingRecord } from "@/lib/types";
import { RecordsTable } from "./table";
import { AddRecordDialog } from "./add-record";

export const metadata: Metadata = { title: "Training records" };

export default async function RecordsPage({ searchParams }: PageProps<"/admin/records">) {
  await requireViewer("hr");
  const sp = await searchParams;
  const supabase = await createClient();
  const [recs, emps, cats, reqs] = await Promise.all([
    supabase.from("training_records").select("*").order("end_date", { ascending: false }).limit(5000),
    supabase.from("employees").select("id, full_name, employee_no, department_id, is_active").order("full_name"),
    supabase.from("training_categories").select("id, name").order("name"),
    supabase.from("mandatory_requirements").select("id, name").order("name"),
  ]);
  const people = new Map((emps.data ?? []).map((e) => [e.id, e]));
  const rows = ((recs.data ?? []) as TrainingRecord[]).map((r) => ({ ...r, employeeName: people.get(r.employee_id)?.full_name ?? "", employeeNo: people.get(r.employee_id)?.employee_no ?? "" }));
  const focus = typeof sp.record === "string" ? rows.find((r) => r.id === sp.record) : undefined;
  return (
    <>
      <PageHeader
        title="Training records"
        description="Attendance, hours and certificates for every employee. Corrections need a reason and are kept in the audit log."
        actions={
          <>
            <ExportMenu report="records" />
            <AddRecordDialog
              employees={(emps.data ?? []).filter((e) => e.is_active).map((e) => ({ id: e.id, name: `${e.full_name} (${e.employee_no})` }))}
              categories={cats.data ?? []}
              requirements={reqs.data ?? []}
            />
          </>
        }
      />
      <RecordsTable rows={rows} initialQuery={focus ? focus.employeeNo : undefined} />
    </>
  );
}
