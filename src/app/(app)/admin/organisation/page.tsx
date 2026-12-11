import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { DepartmentsPanel, LookupPanel } from "./panels";

export const metadata: Metadata = { title: "Departments and roles" };

export default async function OrganisationPage() {
  await requireViewer("hr");
  const supabase = await createClient();
  const [depts, roles, cats, emps] = await Promise.all([
    supabase.from("departments").select("id, code, name, hod_id").order("name"),
    supabase.from("job_roles").select("id, name").order("name"),
    supabase.from("training_categories").select("id, name").order("name"),
    supabase.from("employees").select("id, full_name, designation, department_id, is_active").eq("is_active", true).order("full_name"),
  ]);
  const people = emps.data ?? [];
  const headcount = new Map<string, number>();
  for (const e of people) headcount.set(e.department_id, (headcount.get(e.department_id) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Departments and roles" description="The head of department approves training after the reporting officer and holds the department budget." />
      <div className="grid grid-cols-1 gap-6">
        <DepartmentsPanel departments={(depts.data ?? []).map((d) => ({ ...d, headcount: headcount.get(d.id) ?? 0 }))} people={people} />
        <div className="grid gap-6 lg:grid-cols-2">
          <LookupPanel table="job_roles" title="Job roles" items={roles.data ?? []} />
          <LookupPanel table="training_categories" title="Training categories" items={cats.data ?? []} />
        </div>
      </div>
    </>
  );
}
