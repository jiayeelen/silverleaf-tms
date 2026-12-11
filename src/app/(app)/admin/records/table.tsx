"use client";
import { DataTable, type Column } from "@/components/data-table";
import { AttendanceBadge, Pill } from "@/components/status-badge";
import { dateRange, fmtDate, fmtHours, todaySG, addDays } from "@/lib/format";
import type { TrainingRecord } from "@/lib/types";
import { CorrectRecordDialog } from "./correct-record";
import { CertificateUpload } from "./certificate-upload";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

type Row = TrainingRecord & { employeeName: string; employeeNo: string };

export function RecordsTable({ rows, initialQuery }: { rows: Row[]; initialQuery?: string }) {
  const today = todaySG();
  const soon = addDays(today, 60);
  const certState = (r: Row) => (!r.certificate_expires_on ? "none" : r.certificate_expires_on < today ? "expired" : r.certificate_expires_on <= soon ? "expiring" : "valid");
  const columns: Column<Row>[] = [
    { key: "employee", header: "Employee", sort: (r) => r.employeeName, cell: (r) => <div className="grid"><span className="font-medium">{r.employeeName}</span><span className="text-xs text-muted-foreground">{r.employeeNo}</span></div> },
    { key: "title", header: "Training", sort: (r) => r.title, cell: (r) => <div className="grid"><span>{r.title}</span><span className="text-xs text-muted-foreground">{r.provider ?? ""}{r.application_id ? "" : " · added manually"}</span></div> },
    { key: "dates", header: "Dates", hideBelow: "lg", sort: (r) => r.end_date, cell: (r) => <span className="whitespace-nowrap">{dateRange(r.start_date, r.end_date)}</span> },
    { key: "att", header: "Attendance", sort: (r) => r.attendance, cell: (r) => <div className="grid gap-0.5"><AttendanceBadge value={r.attendance} /><span className="text-xs tabular-nums text-muted-foreground">{fmtHours(r.actual_hours)}</span></div> },
    {
      key: "cert",
      header: "Certificate",
      hideBelow: "md",
      sort: (r) => r.certificate_expires_on,
      cell: (r) => {
        const s = certState(r);
        return (
          <div className="grid gap-0.5 text-xs">
            {r.certificate_path ? <span>PDF on file</span> : r.attendance === "attended" ? <span className="text-muted-foreground">No PDF yet</span> : <span className="text-muted-foreground">–</span>}
            {r.certificate_expires_on && (
              <span className="flex items-center gap-1">
                Expires {fmtDate(r.certificate_expires_on)}
                {s === "expired" && <Pill tone="danger">Expired</Pill>}
                {s === "expiring" && <Pill tone="warning">Expiring</Pill>}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {r.certificate_path && <Button size="icon-sm" variant="ghost" aria-label={`Download certificate for ${r.employeeName}`} render={<a href={`/api/certificates/${r.id}`} />}><Download /></Button>}
          {r.attendance === "attended" && <CertificateUpload record={r} who={r.employeeName} />}
          <CorrectRecordDialog record={r} who={r.employeeName} />
        </div>
      ),
    },
  ];
  return (
    <DataTable
      caption="Training records"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      search={(r) => `${r.employeeName} ${r.employeeNo} ${r.title} ${r.provider ?? ""}`}
      searchPlaceholder="Search by employee, number or training"
      initialQuery={initialQuery}
      filters={[
        { key: "att", label: "Attendance", options: [{ value: "attended", label: "Attended" }, { value: "incomplete", label: "Incomplete" }, { value: "absent", label: "Absent" }], match: (r, v) => r.attendance === v },
        { key: "cert", label: "Certificate", options: [{ value: "missing", label: "PDF missing" }, { value: "expiring", label: "Expiring in 60 days" }, { value: "expired", label: "Expired" }], match: (r, v) => (v === "missing" ? r.attendance === "attended" && !r.certificate_path : certState(r) === v) },
      ]}
      initialSort={{ key: "dates", dir: "desc" }}
      empty={{ title: "No training records", body: "Records are created when attendance is marked, or add one for external training." }}
    />
  );
}
