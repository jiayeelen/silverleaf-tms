"use client";
import { DataTable, type Column } from "@/components/data-table";
import { Pill } from "@/components/status-badge";
import { fmtDate } from "@/lib/format";
import type { Employee, NamedRow } from "@/lib/types";
import { EmployeeDialog, type EmployeeOptions } from "./employee-dialog";
import { EmployeeMenu } from "./employee-menu";

export function EmployeeTable({
  rows,
  meId,
  departments,
  jobRoles,
  opts,
}: {
  rows: Employee[];
  meId: string;
  departments: (NamedRow & { hod_id: string | null })[];
  jobRoles: NamedRow[];
  opts: EmployeeOptions;
}) {
  const dn = new Map(departments.map((d) => [d.id, d.name]));
  const rn = new Map(jobRoles.map((d) => [d.id, d.name]));
  const en = new Map(rows.map((e) => [e.id, e.full_name]));
  const hods = new Set(departments.map((d) => d.hod_id).filter(Boolean));
  const ros = new Set(rows.filter((e) => e.is_active).map((e) => e.reporting_officer_id).filter(Boolean));
  const columns: Column<Employee>[] = [
    {
      key: "name",
      header: "Employee",
      sort: (r) => r.full_name,
      cell: (r) => (
        <div className="grid">
          <span className="font-medium">{r.full_name}</span>
          <span className="text-xs text-muted-foreground">{r.employee_no} · {r.email}</span>
        </div>
      ),
    },
    { key: "dept", header: "Department", hideBelow: "md", sort: (r) => dn.get(r.department_id) ?? "", cell: (r) => <div className="grid"><span>{dn.get(r.department_id)}</span><span className="text-xs text-muted-foreground">{r.designation}{r.job_role_id ? ` · ${rn.get(r.job_role_id)}` : ""}</span></div> },
    { key: "ro", header: "Reporting officer", hideBelow: "lg", sort: (r) => en.get(r.reporting_officer_id ?? "") ?? "", cell: (r) => en.get(r.reporting_officer_id ?? "") ?? <span className="text-muted-foreground">None</span> },
    {
      key: "roles",
      header: "Roles",
      hideBelow: "sm",
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.is_hr_admin && <Pill tone="progress">HR</Pill>}
          {hods.has(r.id) && <Pill tone="info">HOD</Pill>}
          {ros.has(r.id) && <Pill tone="neutral">RO</Pill>}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sort: (r) => (r.is_active ? 0 : 1),
      cell: (r) => (
        <div className="grid gap-0.5">
          {r.is_active ? <Pill tone="success">Active</Pill> : <Pill tone="neutral">Inactive</Pill>}
          <span className="text-xs text-muted-foreground">{r.user_id ? (r.must_change_password ? "Temporary password" : "Can sign in") : "No sign-in"}</span>
        </div>
      ),
    },
    { key: "hired", header: "Joined", hideBelow: "lg", sort: (r) => r.hire_date, cell: (r) => fmtDate(r.hire_date) },
    {
      key: "actions",
      header: "",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <EmployeeDialog employee={r} {...opts} officers={opts.officers.filter((o) => o.id !== r.id)} />
          <EmployeeMenu employee={r} isMe={r.id === meId} canManageLogins={opts.canCreateLogins} />
        </div>
      ),
    },
  ];
  return (
    <DataTable
      caption="Employees"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      search={(r) => `${r.full_name} ${r.employee_no} ${r.email} ${r.designation}`}
      searchPlaceholder="Search name, number, email or designation"
      filters={[
        { key: "dept", label: "Department", options: departments.map((d) => ({ value: d.id, label: d.name })), match: (r, v) => r.department_id === v },
        { key: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }, { value: "nologin", label: "No sign-in" }], match: (r, v) => (v === "active" ? r.is_active : v === "inactive" ? !r.is_active : !r.user_id) },
      ]}
      initialSort={{ key: "name", dir: "asc" }}
      pageSize={20}
      empty={{ title: "No employees yet" }}
    />
  );
}
