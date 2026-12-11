"use client";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data-table";
import { DecisionButtons } from "@/components/decision-buttons";
import { AppStatusBadge, Pill } from "@/components/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EVENT_LABEL } from "@/lib/labels";
import { dateRange, fmtDate, fmtDateTime, fmtMoney } from "@/lib/format";
import type { Application } from "@/lib/types";
import type { AppCourse } from "@/lib/queries";

type Base = Application & { course: AppCourse; employeeName: string; designation: string };
type Pending = Base & { stage: "ro" | "hod" };
type Decided = Base & { decision: string; decisionComment: string | null; decidedOn: string; key: string };

const employeeCell = (r: Base) => (
  <div className="grid">
    <span className="font-medium">{r.employeeName}</span>
    <span className="text-xs text-muted-foreground">{r.designation}</span>
  </div>
);
const courseCell = (r: Base) => (
  <div className="grid">
    <Link href={`/applications/${r.id}`} className="text-primary hover:underline">{r.course.title}</Link>
    <span className="text-xs text-muted-foreground">{dateRange(r.course.start_date, r.course.end_date)}</span>
  </div>
);

export function ApprovalsView({ pending, decided }: { pending: Pending[]; decided: Decided[] }) {
  const pendingCols: Column<Pending>[] = [
    { key: "employee", header: "Employee", sort: (r) => r.employeeName, cell: employeeCell },
    { key: "course", header: "Course", sort: (r) => r.course.start_date, cell: courseCell },
    { key: "stage", header: "Your step", hideBelow: "md", cell: (r) => <Pill tone="progress">{r.stage === "ro" ? "Reporting officer" : r.hod_id ? "Head of department" : "HR (no HOD)"}</Pill> },
    { key: "cost", header: "Cost", hideBelow: "md", align: "right", sort: (r) => Number(r.cost), cell: (r) => (Number(r.cost) ? fmtMoney(r.cost) : "Free") },
    { key: "submitted", header: "Waiting since", hideBelow: "lg", sort: (r) => r.updated_at, cell: (r) => fmtDate(r.updated_at.slice(0, 10)) },
    { key: "actions", header: "Decision", align: "right", cell: (r) => <div className="flex justify-end gap-2"><DecisionButtons size="sm" applicationId={r.id} stage={r.stage} employee={r.employeeName} course={r.course} /></div> },
  ];
  const decidedCols: Column<Decided>[] = [
    { key: "employee", header: "Employee", sort: (r) => r.employeeName, cell: employeeCell },
    { key: "course", header: "Course", sort: (r) => r.course.start_date, cell: courseCell },
    { key: "decision", header: "Your decision", cell: (r) => <div className="grid gap-0.5"><span>{EVENT_LABEL[r.decision]}</span>{r.decisionComment && <span className="text-xs text-muted-foreground">{r.decisionComment}</span>}</div> },
    { key: "status", header: "Now", hideBelow: "md", cell: (r) => <AppStatusBadge status={r.status} /> },
    { key: "when", header: "Decided", hideBelow: "lg", sort: (r) => r.decidedOn, cell: (r) => fmtDateTime(r.decidedOn) },
  ];
  return (
    <Tabs defaultValue="pending">
      <TabsList>
        <TabsTrigger value="pending">Waiting for you ({pending.length})</TabsTrigger>
        <TabsTrigger value="decided">Decided by you</TabsTrigger>
      </TabsList>
      <TabsContent value="pending" className="mt-4">
        <DataTable
          caption="Applications waiting for your decision"
          rows={pending}
          columns={pendingCols}
          rowKey={(r) => r.id}
          search={(r) => `${r.employeeName} ${r.course.title}`}
          searchPlaceholder="Search by employee or course"
          initialSort={{ key: "course", dir: "asc" }}
          empty={{ title: "Nothing is waiting for you", body: "New applications from your team will appear here, and you will get a notification." }}
        />
      </TabsContent>
      <TabsContent value="decided" className="mt-4">
        <DataTable
          caption="Applications you decided"
          rows={decided}
          columns={decidedCols}
          rowKey={(r) => r.key}
          search={(r) => `${r.employeeName} ${r.course.title}`}
          initialSort={{ key: "when", dir: "desc" }}
          empty={{ title: "No decisions yet" }}
        />
      </TabsContent>
    </Tabs>
  );
}
