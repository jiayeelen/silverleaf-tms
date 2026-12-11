"use client";
import { DataTable, type Column } from "@/components/data-table";
import { Pill } from "@/components/status-badge";
import { fmtDateTime } from "@/lib/format";
import { APP_STATUS, EVENT_LABEL } from "@/lib/labels";
import type { AppStatus } from "@/lib/types";

export type AuditRow = {
  id: number | string;
  actor_name: string;
  /** "insert" | "update" | "delete" from audit_logs, or "decision" for an application event */
  action: string;
  /** application event type, for decisions */
  event?: string;
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
};

const TABLE_LABEL: Record<string, string> = {
  employees: "Employee",
  departments: "Department",
  job_roles: "Job role",
  training_categories: "Category",
  courses: "Course",
  mandatory_requirements: "Requirement",
  training_records: "Training record",
  budgets: "Budget",
  expenditures: "Expenditure",
  settings: "Setting",
  applications: "Application",
};
// audit_logs stores the trigger operation in lower case
const ACTION_TONE = { insert: "success", update: "info", delete: "danger", decision: "progress" } as const;
const ACTION_LABEL: Record<string, string> = { insert: "Created", update: "Changed", delete: "Deleted", decision: "Decision" };
const HIDDEN = new Set(["id", "created_at", "updated_at", "user_id"]);

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "empty" : Array.isArray(v) ? (v.length ? `${v.length} selected` : "none") : typeof v === "object" ? JSON.stringify(v) : String(v));

function label(r: AuditRow) {
  const d = r.new_data ?? r.old_data ?? {};
  return String(d.title ?? d.full_name ?? d.name ?? d.description ?? d.key ?? d.code ?? r.record_id ?? "");
}

const statusLabel = (v: unknown) => (v ? APP_STATUS[v as AppStatus]?.label ?? String(v) : "none");

function Changes({ r }: { r: AuditRow }) {
  if (r.action === "decision") {
    return (
      <span>
        {EVENT_LABEL[r.event ?? ""] ?? r.event}
        {r.new_data?.status ? (
          <span className="text-muted-foreground">
            {" "}({r.old_data ? `${statusLabel(r.old_data.status)} → ` : ""}{statusLabel(r.new_data.status)})
          </span>
        ) : null}
      </span>
    );
  }
  if (r.action === "update" && r.old_data && r.new_data) {
    const keys = Object.keys(r.new_data).filter((k) => !HIDDEN.has(k) && JSON.stringify(r.old_data![k]) !== JSON.stringify(r.new_data![k]));
    if (!keys.length) return <span className="text-muted-foreground">No visible change</span>;
    return (
      <ul className="grid gap-0.5">
        {keys.slice(0, 8).map((k) => (
          <li key={k} className="break-words">
            <span className="font-medium">{k.replaceAll("_", " ")}</span>: <span className="text-muted-foreground line-through">{show(r.old_data![k])}</span> → {show(r.new_data![k])}
          </li>
        ))}
        {keys.length > 8 && <li className="text-muted-foreground">and {keys.length - 8} more</li>}
      </ul>
    );
  }
  return <span className="text-muted-foreground">{r.action === "insert" ? "New record" : "Record removed"}</span>;
}

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  const columns: Column<AuditRow>[] = [
    { key: "when", header: "When", sort: (r) => r.created_at, cell: (r) => <span className="whitespace-nowrap">{fmtDateTime(r.created_at)}</span> },
    { key: "who", header: "Who", sort: (r) => r.actor_name, cell: (r) => r.actor_name },
    {
      key: "what",
      header: "What",
      cell: (r) => (
        <div className="grid grid-cols-1 gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <Pill tone={ACTION_TONE[r.action as keyof typeof ACTION_TONE] ?? "neutral"}>{ACTION_LABEL[r.action] ?? r.action}</Pill>
            <span>{TABLE_LABEL[r.table_name] ?? r.table_name}</span>
            <span className="text-muted-foreground">{label(r)}</span>
          </span>
          {r.reason && <span className="text-xs">{r.action === "decision" ? "Comment" : "Reason"}: {r.reason}</span>}
        </div>
      ),
    },
    { key: "changes", header: "Changes", hideBelow: "md", className: "text-xs max-w-md", cell: (r) => <Changes r={r} /> },
  ];
  return (
    <DataTable
      caption="Audit log"
      rows={rows}
      columns={columns}
      rowKey={(r) => String(r.id)}
      search={(r) => `${r.actor_name} ${label(r)} ${r.reason ?? ""} ${TABLE_LABEL[r.table_name] ?? r.table_name} ${EVENT_LABEL[r.event ?? ""] ?? ""}`}
      searchPlaceholder="Search by person, record or reason"
      filters={[
        { key: "table", label: "Record type", options: Object.entries(TABLE_LABEL).map(([value, l]) => ({ value, label: l })), match: (r, v) => r.table_name === v },
        { key: "action", label: "Action", options: Object.entries(ACTION_LABEL).map(([value, l]) => ({ value, label: l })), match: (r, v) => r.action === v },
      ]}
      initialSort={{ key: "when", dir: "desc" }}
      pageSize={25}
      empty={{ title: "No audit entries yet" }}
    />
  );
}
