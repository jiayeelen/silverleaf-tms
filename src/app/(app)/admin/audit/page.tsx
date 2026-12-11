import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { AuditTable, type AuditRow } from "./table";

export const metadata: Metadata = { title: "Audit log" };

type EventRow = {
  id: number;
  actor_name: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  comment: string | null;
  created_at: string;
  application: { id: string; employee: { full_name: string } | null; course: { title: string } | null } | null;
};

export default async function AuditPage() {
  await requireViewer("hr");
  const supabase = await createClient();
  const [changes, events] = await Promise.all([
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(2000),
    // Application decisions live in their own history table; show them here too so HR has one trail.
    supabase
      .from("application_events")
      .select("id, actor_name, action, from_status, to_status, comment, created_at, application:applications(id, employee:employees!employee_id(full_name), course:courses(title))")
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);
  const decisionRows: AuditRow[] = ((events.data ?? []) as unknown as EventRow[]).map((e) => ({
    id: `e${e.id}`,
    actor_name: e.actor_name,
    action: "decision",
    event: e.action,
    table_name: "applications",
    record_id: e.application?.id ?? null,
    old_data: e.from_status ? { status: e.from_status } : null,
    new_data: { title: [e.application?.employee?.full_name, e.application?.course?.title].filter(Boolean).join(" · "), status: e.to_status },
    reason: e.comment,
    created_at: e.created_at,
  }));
  const rows = [...((changes.data ?? []) as AuditRow[]), ...decisionRows].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <PageHeader title="Audit log" description="Every change to employees, courses, applications, training records, budgets and settings: who, when, what changed and why. Entries cannot be edited or deleted." />
      <AuditTable rows={rows} />
    </>
  );
}
