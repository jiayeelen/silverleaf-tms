"use client";
import { DataTable, type Column } from "@/components/data-table";
import { ComplianceBadge, Pill } from "@/components/status-badge";
import { COMPLIANCE } from "@/lib/labels";
import { fmtDate } from "@/lib/format";
import type { ComplianceRow } from "@/lib/types";

/** One row per employee and requirement, with status, dates and a registered flag. */
export function ComplianceTable({ rows, showDepartment = true }: { rows: ComplianceRow[]; showDepartment?: boolean }) {
  const columns: Column<ComplianceRow>[] = [
    { key: "employee", header: "Employee", sort: (r) => r.employee_name, cell: (r) => <div className="grid"><span className="font-medium">{r.employee_name}</span><span className="text-xs text-muted-foreground">{r.employee_no} · {r.designation}</span></div> },
    ...(showDepartment ? [{ key: "dept", header: "Department", hideBelow: "md" as const, sort: (r: ComplianceRow) => r.department_name, cell: (r: ComplianceRow) => r.department_name }] : []),
    { key: "req", header: "Requirement", sort: (r) => r.requirement_name, cell: (r) => r.requirement_name },
    { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <div className="flex flex-wrap gap-1"><ComplianceBadge value={r.status} overdue={r.is_overdue} />{r.is_registered && <Pill tone="info">Registered</Pill>}</div> },
    { key: "done", header: "Completed", hideBelow: "lg", sort: (r) => r.completed_on, cell: (r) => fmtDate(r.completed_on) },
    { key: "due", header: "Due or expires", hideBelow: "md", sort: (r) => r.due_date, cell: (r) => fmtDate(r.due_date) },
  ];
  const outstanding = rows.filter((r) => r.status === "pending" || r.status === "expired").length;
  return (
    <DataTable
      caption="Mandatory training compliance"
      rows={rows}
      columns={columns}
      rowKey={(r) => `${r.employee_id}-${r.requirement_id}`}
      search={(r) => `${r.employee_name} ${r.employee_no} ${r.requirement_name} ${r.department_name}`}
      searchPlaceholder="Search employees or requirements"
      filters={[
        { key: "status", label: "Status", options: [...Object.entries(COMPLIANCE).map(([v, s]) => ({ value: v, label: s.label })), { value: "overdue", label: "Overdue" }, { value: "outstanding", label: `Outstanding (${outstanding})` }], match: (r, v) => (v === "overdue" ? r.is_overdue : v === "outstanding" ? r.status === "pending" || r.status === "expired" : r.status === v) },
        { key: "req", label: "Requirement", options: [...new Map(rows.map((r) => [r.requirement_id, r.requirement_name])).entries()].map(([value, label]) => ({ value, label })), match: (r, v) => r.requirement_id === v },
        ...(showDepartment ? [{ key: "dept", label: "Department", options: [...new Map(rows.map((r) => [r.department_id, r.department_name])).entries()].map(([value, label]) => ({ value, label })), match: (r: ComplianceRow, v: string) => r.department_id === v }] : []),
      ]}
      initialSort={{ key: "due", dir: "asc" }}
      empty={{ title: "No mandatory requirements apply", body: "HR sets mandatory requirements by department, job role or designation." }}
    />
  );
}
