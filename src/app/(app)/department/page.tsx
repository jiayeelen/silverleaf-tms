import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readPeriod } from "@/lib/period";
import { PageHeader, Section } from "@/components/page-header";
import { DashboardFilters } from "@/components/dashboard-filters";
import { StatsView } from "@/components/stats-view";
import { ExportMenu } from "@/components/export-menu";
import { ComplianceTable } from "@/components/compliance-table";
import { fmtMoney, todaySG } from "@/lib/format";
import type { BudgetSummary, ComplianceRow, DashboardStats } from "@/lib/types";

export const metadata: Metadata = { title: "My department" };

export default async function DepartmentPage({ searchParams }: PageProps<"/department">) {
  const viewer = await requireViewer("hod");
  const sp = await searchParams;
  const { from, to, presets } = readPeriod(sp);
  const dept = viewer.hodDepartments.find((d) => d.id === sp.department) ?? viewer.hodDepartments[0];
  const supabase = await createClient();
  const year = Number(todaySG().slice(0, 4));
  const [stats, budget, compliance] = await Promise.all([
    supabase.rpc("dashboard_stats", { p_from: from, p_to: to, p_department: dept.id }),
    supabase.rpc("budget_summary", { p_year: year }),
    supabase.rpc("get_compliance", { p_department: dept.id }),
  ]);
  const b = ((budget.data ?? []) as BudgetSummary[]).find((x) => x.department_id === dept.id);
  const used = b && Number(b.budget) > 0 ? Math.min(100, Math.round(((Number(b.actual_spend) + Number(b.committed_uninvoiced)) / Number(b.budget)) * 100)) : 0;

  return (
    <>
      <PageHeader
        title={dept.name}
        description="Training spend, participation and mandatory compliance for your department."
        actions={
          <>
            <ExportMenu report="compliance" params={{ department: dept.id }} label="Compliance report" />
            <ExportMenu report="budget" params={{ year: String(year), department: dept.id }} label="Budget report" />
          </>
        }
      />
      <DashboardFilters from={from} to={to} department={viewer.hodDepartments.length > 1 ? dept.id : undefined} departments={viewer.hodDepartments.length > 1 ? viewer.hodDepartments : undefined} presets={presets} />

      {b && (
        <Section className="mb-6" title={`Training budget ${year}`} description="Spending is net of grants. Committed means approved but not yet invoiced.">
          <div className="grid gap-4 md:grid-cols-[1fr_auto]">
            <div>
              <div className="h-2.5 overflow-hidden rounded bg-muted" role="img" aria-label={`${used}% of the budget used or committed`}>
                <div className="h-full rounded bg-primary" style={{ width: `${used}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{used}% used or committed</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-5">
              {[
                ["Budget", b.budget], ["Spent", b.actual_spend], ["Committed", b.committed_uninvoiced], ["Awaiting approval", b.pending_cost], ["Remaining", b.remaining],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className={`tabular-nums font-medium ${k === "Remaining" && Number(v) < 0 ? "text-[var(--tone-danger)]" : ""}`}>{fmtMoney(v as number, true)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      )}

      {stats.data && <StatsView s={stats.data as DashboardStats} showDepartments={false} />}

      <Section className="mt-6" title="Mandatory training compliance">
        <ComplianceTable rows={(compliance.data ?? []) as ComplianceRow[]} showDepartment={false} />
      </Section>
    </>
  );
}
