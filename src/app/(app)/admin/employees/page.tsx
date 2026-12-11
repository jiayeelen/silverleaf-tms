import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import type { Employee } from "@/lib/types";
import { EmployeeTable } from "./table";
import { EmployeeDialog } from "./employee-dialog";

export const metadata: Metadata = { title: "Employees" };

export default async function EmployeesPage() {
  const viewer = await requireViewer("hr");
  const supabase = await createClient();
  const [emps, depts, roles] = await Promise.all([
    supabase.from("employees").select("*").order("full_name"),
    supabase.from("departments").select("id, name, hod_id").order("name"),
    supabase.from("job_roles").select("id, name").order("name"),
  ]);
  const list = (emps.data ?? []) as Employee[];
  const opts = {
    departments: (depts.data ?? []).map((d) => ({ id: d.id, name: d.name })),
    jobRoles: roles.data ?? [],
    officers: list.filter((e) => e.is_active).map((e) => ({ id: e.id, name: `${e.full_name} (${e.designation})` })),
    canCreateLogins: isSupabaseAdminConfigured(),
  };
  return (
    <>
      <PageHeader
        title="Employees"
        description="Staff records, reporting lines and sign-in access. Reporting officer and head of department roles come from these settings."
        actions={
          <>
            <ExportMenu report="employees" />
            <EmployeeDialog employee={null} {...opts} />
          </>
        }
      />
      <EmployeeTable rows={list} meId={viewer.employee.id} departments={depts.data ?? []} jobRoles={roles.data ?? []} opts={opts} />
    </>
  );
}
