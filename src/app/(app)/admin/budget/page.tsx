import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Section, Stat } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { Button } from "@/components/ui/button";
import { fmtMoney, todaySG } from "@/lib/format";
import type { BudgetSummary, Expenditure } from "@/lib/types";
import { BudgetRow } from "./budget-row";
import { ExpenditureTable } from "./expenditures";

export const metadata: Metadata = { title: "Training budget" };

export default async function BudgetPage({ searchParams }: PageProps<"/admin/budget">) {
  await requireViewer("hr");
  const sp = await searchParams;
  const thisYear = Number(todaySG().slice(0, 4));
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : thisYear;
  const supabase = await createClient();
  const [summary, exps, courses, depts, budgets] = await Promise.all([
    supabase.rpc("budget_summary", { p_year: year }),
    supabase.from("expenditures").select("*").eq("fiscal_year", year).order("created_at", { ascending: false }),
    supabase.from("courses").select("id, code, title").gte("start_date", `${year - 1}-01-01`).lte("start_date", `${year + 1}-12-31`).order("start_date", { ascending: false }),
    supabase.from("departments").select("id, name").order("name"),
    supabase.from("budgets").select("department_id, notes").eq("fiscal_year", year),
  ]);
  const rows = (summary.data ?? []) as BudgetSummary[];
  const notes = new Map((budgets.data ?? []).map((b) => [b.department_id, b.notes as string | null]));
  const sum = (k: keyof BudgetSummary) => rows.reduce((s, r) => s + Number(r[k]), 0);
  const years = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2];

  return (
    <>
      <PageHeader
        title={`Training budget ${year}`}
        description="Budgets per department, approved costs, spending net of grants, and invoices."
        actions={
          <>
            <div className="flex rounded-lg border p-0.5" role="group" aria-label="Year">
              {years.map((yy) => (
                <Button key={yy} size="sm" variant={yy === year ? "secondary" : "ghost"} aria-current={yy === year ? "page" : undefined} render={<Link href={`/admin/budget?year=${yy}`} />}>{yy}</Button>
              ))}
            </div>
            <ExportMenu report="budget" params={{ year: String(year) }} label="Budget report" />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total budget" value={fmtMoney(sum("budget"), true)} />
        <Stat label="Spent (net of grants)" value={fmtMoney(sum("actual_spend"), true)} note={`${fmtMoney(sum("grants"), true)} in grants`} />
        <Stat label="Approved, not invoiced" value={fmtMoney(sum("committed_uninvoiced"), true)} />
        <Stat label="Awaiting approval" value={fmtMoney(sum("pending_cost"), true)} />
        <Stat label="Remaining" value={fmtMoney(sum("remaining"), true)} tone={sum("remaining") < 0 ? "danger" : undefined} />
      </div>
      <Section className="mb-6" title="Departments" description="Remaining = budget − spent − approved but not invoiced. Edit a budget with the pencil.">
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Budget by department for {year}</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="py-2 pr-3 font-medium">Department</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Budget</th>
                <th scope="col" className="hidden py-2 pr-3 text-right font-medium md:table-cell">Approved costs</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Spent</th>
                <th scope="col" className="hidden py-2 pr-3 text-right font-medium lg:table-cell">Committed</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Remaining</th>
                <th scope="col" className="py-2"><span className="sr-only">Edit</span></th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {rows.map((r) => <BudgetRow key={r.department_id} row={r} year={year} notes={notes.get(r.department_id) ?? null} />)}
            </tbody>
          </table>
        </div>
      </Section>
      <ExpenditureTable
        year={year}
        rows={(exps.data ?? []) as Expenditure[]}
        departments={depts.data ?? []}
        courses={(courses.data ?? []).map((c) => ({ id: c.id, name: `${c.code} ${c.title}` }))}
      />
    </>
  );
}
