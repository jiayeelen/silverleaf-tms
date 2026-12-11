import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Section, Stat } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { ComplianceTable } from "@/components/compliance-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtPercent } from "@/lib/format";
import type { ComplianceRow, Requirement } from "@/lib/types";
import { RequirementsPanel } from "./requirements";
import { RunRemindersButton } from "@/components/run-reminders-button";

export const metadata: Metadata = { title: "Mandatory compliance" };

const pct = (ok: number, total: number) => (total ? Math.round((ok / total) * 1000) / 10 : null);

export default async function CompliancePage() {
  await requireViewer("hr");
  const supabase = await createClient();
  const [comp, reqs, depts, roles] = await Promise.all([
    supabase.rpc("get_compliance"),
    supabase.from("mandatory_requirements").select("*").order("name"),
    supabase.from("departments").select("id, name").order("name"),
    supabase.from("job_roles").select("id, name").order("name"),
  ]);
  const rows = (comp.data ?? []) as ComplianceRow[];
  const ok = (r: ComplianceRow) => r.status === "completed" || r.status === "expiring";
  const byDept = new Map<string, { name: string; total: number; ok: number; overdue: number }>();
  for (const r of rows) {
    const d = byDept.get(r.department_id) ?? { name: r.department_name, total: 0, ok: 0, overdue: 0 };
    d.total++;
    if (ok(r)) d.ok++;
    if (r.is_overdue || r.status === "expired") d.overdue++;
    byDept.set(r.department_id, d);
  }
  const byEmp = new Map<string, { total: number; ok: number }>();
  for (const r of rows) {
    const e = byEmp.get(r.employee_id) ?? { total: 0, ok: 0 };
    e.total++;
    if (ok(r)) e.ok++;
    byEmp.set(r.employee_id, e);
  }
  const fullyCompliant = [...byEmp.values()].filter((e) => e.ok === e.total).length;
  const okCount = rows.filter(ok).length;

  return (
    <>
      <PageHeader title="Mandatory compliance" description="Who has completed the training their department, job role or designation requires." actions={<><RunRemindersButton /><ExportMenu report="compliance" label="Export compliance" /></>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Overall compliance" value={fmtPercent(pct(okCount, rows.length))} note={`${okCount} of ${rows.length} requirements met`} />
        <Stat label="Fully compliant staff" value={`${fullyCompliant} of ${byEmp.size}`} />
        <Stat label="Expiring in 60 days" value={rows.filter((r) => r.status === "expiring").length} tone="warning" />
        <Stat label="Overdue or expired" value={rows.filter((r) => r.is_overdue || r.status === "expired").length} tone="danger" />
      </div>
      <Tabs defaultValue="matrix">
        <TabsList>
          <TabsTrigger value="matrix">By employee</TabsTrigger>
          <TabsTrigger value="departments">By department</TabsTrigger>
          <TabsTrigger value="requirements">Requirements</TabsTrigger>
        </TabsList>
        <TabsContent value="matrix" className="mt-4">
          <ComplianceTable rows={rows} />
        </TabsContent>
        <TabsContent value="departments" className="mt-4">
          <Section title="Compliance by department">
            <div className="relative overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Compliance percentage by department</caption>
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 font-medium">Department</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Compliance</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Met</th>
                    <th scope="col" className="py-2 text-right font-medium">Overdue or expired</th>
                  </tr>
                </thead>
                <tbody className="divide-y tabular-nums">
                  {[...byDept.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, d]) => {
                    const p = pct(d.ok, d.total) ?? 0;
                    return (
                      <tr key={id}>
                        <td className="py-2 pr-3">{d.name}</td>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-32 overflow-hidden rounded bg-muted" aria-hidden><div className="h-full rounded bg-primary" style={{ width: `${p}%` }} /></div>
                            <span>{fmtPercent(p)}</span>
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right">{d.ok} of {d.total}</td>
                        <td className={`py-2 text-right ${d.overdue ? "text-[var(--tone-danger)]" : ""}`}>{d.overdue}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        </TabsContent>
        <TabsContent value="requirements" className="mt-4">
          <RequirementsPanel requirements={(reqs.data ?? []) as Requirement[]} departments={depts.data ?? []} jobRoles={roles.data ?? []} />
        </TabsContent>
      </Tabs>
    </>
  );
}
