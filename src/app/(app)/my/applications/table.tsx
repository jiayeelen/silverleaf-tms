"use client";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data-table";
import { ApprovalSteps } from "@/components/approval-steps";
import { AppStatusBadge } from "@/components/status-badge";
import { WithdrawButton } from "@/components/withdraw-button";
import { Button } from "@/components/ui/button";
import { APP_STATUS, APP_STATUSES } from "@/lib/labels";
import { dateRange, fmtDate, fmtMoney, fmtTime, todaySG } from "@/lib/format";
import type { Application } from "@/lib/types";
import type { AppCourse } from "@/lib/queries";

type Row = Application & {
  course: AppCourse;
  rejectedAt: "ro" | "hod" | null;
  rejectionReason: string | null;
  lastWithdrawDay: string;
  position: number | null;
};

export function MyApplicationsTable({ rows, isHR }: { rows: Row[]; isHR: boolean }) {
  const today = todaySG();
  const columns: Column<Row>[] = [
    {
      key: "course",
      header: "Course",
      sort: (r) => r.course.title,
      cell: (r) => (
        <div className="grid grid-cols-1 gap-1">
          <Link href={`/applications/${r.id}`} className="font-medium text-primary hover:underline">{r.course.title}</Link>
          <span className="text-xs text-muted-foreground">{dateRange(r.course.start_date, r.course.end_date)}, {fmtTime(r.course.start_time)}–{fmtTime(r.course.end_time)}</span>
          {r.status === "rejected" && r.rejectionReason && <span className="text-xs text-[var(--tone-danger)]">Reason: {r.rejectionReason}</span>}
          {r.status === "waitlisted" && r.position ? <span className="text-xs text-[var(--tone-warning)]">Number {r.position} on the waiting list</span> : null}
        </div>
      ),
    },
    { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <AppStatusBadge status={r.status} /> },
    { key: "progress", header: "Progress", hideBelow: "lg", cell: (r) => <ApprovalSteps status={r.status} rejectedAt={r.rejectedAt} hasRo={r.ro_id !== null} compact /> },
    { key: "submitted", header: "Submitted", hideBelow: "md", sort: (r) => r.submitted_at, cell: (r) => fmtDate(r.submitted_at.slice(0, 10)) },
    { key: "cost", header: "Cost", hideBelow: "md", align: "right", sort: (r) => Number(r.cost), cell: (r) => (Number(r.cost) ? fmtMoney(r.cost) : "Free") },
    {
      key: "actions",
      header: "",
      cell: (r) => {
        const active = ["pending_ro", "pending_hod", "waitlisted", "approved"].includes(r.status) && r.course.end_date >= today;
        return (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" render={<Link href={`/applications/${r.id}`} />}>Details</Button>
            {active && <WithdrawButton size="sm" applicationId={r.id} asHR={false} hrOwn={isHR} approved={r.status === "approved"} fee={Number(r.course.fee)} lastDay={r.status === "approved" && !isHR ? r.lastWithdrawDay : null} />}
          </div>
        );
      },
    },
  ];
  return (
    <DataTable
      caption="My training applications"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      search={(r) => `${r.course.title} ${r.course.code}`}
      searchPlaceholder="Search my applications"
      filters={[{ key: "status", label: "Status", options: APP_STATUSES.map((s) => ({ value: s, label: APP_STATUS[s].label })), match: (r, v) => r.status === v }]}
      initialSort={{ key: "submitted", dir: "desc" }}
      empty={{ title: "You haven't applied for any training yet", body: "Find a course in the catalogue and apply. Your applications and their approval progress appear here." }}
    />
  );
}
