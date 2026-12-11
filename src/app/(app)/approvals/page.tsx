import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APPLICATION_SELECT, getDirectory, type AppCourse } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import type { Application, ApplicationEvent } from "@/lib/types";
import { ApprovalsView } from "./view";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const viewer = await requireViewer("approver");
  const supabase = await createClient();
  const me = viewer.employee.id;
  const filters = [`and(status.eq.pending_ro,ro_id.eq.${me})`, `and(status.eq.pending_hod,hod_id.eq.${me})`];
  if (viewer.isHR) filters.push("and(status.eq.pending_hod,hod_id.is.null)");
  const [pending, decided, people] = await Promise.all([
    supabase.from("applications").select(APPLICATION_SELECT).or(filters.join(",")).neq("employee_id", me).order("submitted_at"),
    supabase
      .from("application_events")
      .select("application_id, action, comment, created_at")
      .eq("actor_id", me)
      .in("action", ["approved_by_ro", "rejected_by_ro", "approved_by_hod", "rejected_by_hod", "approved_by_ro_and_hod"])
      .order("created_at", { ascending: false })
      .limit(100),
    getDirectory(supabase),
  ]);
  const decidedEvents = (decided.data ?? []) as Pick<ApplicationEvent, "application_id" | "action" | "comment" | "created_at">[];
  const decidedApps = decidedEvents.length
    ? ((await supabase.from("applications").select(APPLICATION_SELECT).in("id", decidedEvents.map((e) => e.application_id))).data ?? [])
    : [];

  const name = (id: string) => people.get(id)?.full_name ?? "Employee";
  const desig = (id: string) => people.get(id)?.designation ?? "";
  const pendingRows = ((pending.data ?? []) as (Application & { course: AppCourse })[]).map((a) => ({
    ...a,
    employeeName: name(a.employee_id),
    designation: desig(a.employee_id),
    stage: a.status === "pending_ro" ? ("ro" as const) : ("hod" as const),
  }));
  const decidedRows = decidedEvents
    .map((e) => {
      const a = (decidedApps as (Application & { course: AppCourse })[]).find((x) => x.id === e.application_id);
      return a ? { ...a, employeeName: name(a.employee_id), designation: desig(a.employee_id), decision: e.action, decisionComment: e.comment, decidedOn: e.created_at, key: `${a.id}-${e.created_at}` } : null;
    })
    .filter((x) => x !== null);

  return (
    <>
      <PageHeader
        title="Approvals"
        description={
          viewer.isHOD
            ? "Applications from your team and department. Reporting officers check manpower; heads of department check budget and operations."
            : "Applications from your direct reports. Check that the ward or unit can release them on the training dates."
        }
      />
      <ApprovalsView pending={pendingRows} decided={decidedRows} />
    </>
  );
}
