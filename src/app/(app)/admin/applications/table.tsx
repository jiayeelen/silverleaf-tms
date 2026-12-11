"use client";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data-table";
import { AppStatusBadge } from "@/components/status-badge";
import { WithdrawButton } from "@/components/withdraw-button";
import { APP_STATUS, APP_STATUSES } from "@/lib/labels";
import { dateRange, fmtDate, fmtMoney } from "@/lib/format";
import type { Application, NamedRow } from "@/lib/types";
import type { AppCourse } from "@/lib/queries";

type Row = Application & { course: AppCourse; employeeName: string; roName: string | null; hodName: string | null };

export function AllApplicationsTable({ rows, departments, today, meId }: { rows: Row[]; departments: NamedRow[]; today: string; meId: string }) {
  const columns: Column<Row>[] = [
    { key: "employee", header: "Employee", sort: (r) => r.employeeName, cell: (r) => <Link href={`/applications/${r.id}`} className="font-medium text-primary hover:underline">{r.employeeName}</Link> },
    { key: "course", header: "Course", sort: (r) => r.course.start_date, cell: (r) => <div className="grid"><span>{r.course.title}</span><span className="text-xs text-muted-foreground">{dateRange(r.course.start_date, r.course.end_date)}</span></div> },
    { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <AppStatusBadge status={r.status} /> },
    {
      key: "approvers",
      header: "Approvers",
      hideBelow: "lg",
      cell: (r) => (
        <div className="grid text-xs text-muted-foreground">
          <span>RO: {r.roName ?? "none"}</span>
          <span>HOD: {r.hodName ?? "HR"}</span>
        </div>
      ),
    },
    { key: "cost", header: "Cost", hideBelow: "md", align: "right", sort: (r) => Number(r.cost), cell: (r) => (Number(r.cost) ? fmtMoney(r.cost) : "Free") },
    { key: "submitted", header: "Submitted", hideBelow: "md", sort: (r) => r.submitted_at, cell: (r) => fmtDate(r.submitted_at.slice(0, 10)) },
    {
      key: "actions",
      header: "",
      cell: (r) =>
        ["pending_ro", "pending_hod", "waitlisted", "approved"].includes(r.status) && r.course.end_date >= today ? (
          <div className="flex justify-end">
            <WithdrawButton size="sm" applicationId={r.id} asHR={r.employee_id !== meId} hrOwn approved={r.status === "approved"} fee={Number(r.course.fee)} lastDay={null} />
          </div>
        ) : null,
    },
  ];
  return (
    <DataTable
      caption="All training applications"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      search={(r) => `${r.employeeName} ${r.course.title} ${r.course.code}`}
      searchPlaceholder="Search employee or course"
      filters={[
        { key: "status", label: "Status", options: APP_STATUSES.map((s) => ({ value: s, label: APP_STATUS[s].label })), match: (r, v) => r.status === v },
        { key: "dept", label: "Department", options: departments.map((d) => ({ value: d.id, label: d.name })), match: (r, v) => r.department_id === v },
      ]}
      initialSort={{ key: "submitted", dir: "desc" }}
      pageSize={20}
      empty={{ title: "No applications yet" }}
    />
  );
}
