import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APPLICATION_SELECT, type AppCourse } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/format";
import type { Application, ApplicationEvent } from "@/lib/types";
import { MyApplicationsTable } from "./table";

export const metadata: Metadata = { title: "My applications" };

export default async function MyApplicationsPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const [apps, settings] = await Promise.all([
    supabase.from("applications").select(APPLICATION_SELECT).eq("employee_id", viewer.employee.id).order("submitted_at", { ascending: false }),
    supabase.from("settings").select("value").eq("key", "withdraw_cutoff_days").maybeSingle(),
  ]);
  const rows = (apps.data ?? []) as (Application & { course: AppCourse })[];
  const ids = rows.map((r) => r.id);
  const { data: rejections } = ids.length
    ? await supabase.from("application_events").select("application_id, action, comment").in("application_id", ids).in("action", ["rejected_by_ro", "rejected_by_hod"])
    : { data: [] as Pick<ApplicationEvent, "application_id" | "action" | "comment">[] };
  const cutoff = Number(settings.data?.value ?? 7);
  // Position on the waiting list (FIFO), computed in the database
  const positions: Record<string, number> = {};
  for (const r of rows.filter((x) => x.status === "waitlisted")) {
    const { data } = await supabase.rpc("waitlist_position", { p_application_id: r.id });
    positions[r.id] = Number(data ?? 0);
  }

  const data = rows.map((r) => {
    const rej = (rejections ?? []).find((e) => e.application_id === r.id);
    return {
      ...r,
      rejectedAt: rej ? (rej.action === "rejected_by_hod" ? ("hod" as const) : ("ro" as const)) : null,
      rejectionReason: rej?.comment ?? null,
      lastWithdrawDay: addDays(r.course.start_date, -cutoff),
      position: positions[r.id] ?? null,
    };
  });

  return (
    <>
      <PageHeader
        title="My applications"
        description="Track each application through reporting officer and head of department approval."
        actions={<Button render={<Link href="/courses" />}>Browse courses</Button>}
      />
      <MyApplicationsTable rows={data} isHR={viewer.isHR} />
    </>
  );
}
