import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { Button } from "@/components/ui/button";
import type { Course } from "@/lib/types";
import { AdminCourseTable } from "./table";

export const metadata: Metadata = { title: "Manage courses" };

export default async function AdminCoursesPage() {
  await requireViewer("hr");
  const supabase = await createClient();
  const [courses, cats, pending] = await Promise.all([
    supabase.from("courses").select("*").order("start_date", { ascending: false }),
    supabase.from("training_categories").select("id, name"),
    supabase.from("applications").select("course_id").in("status", ["pending_ro", "pending_hod", "waitlisted"]),
  ]);
  const catName = new Map((cats.data ?? []).map((c) => [c.id, c.name]));
  const waiting = new Map<string, number>();
  for (const a of pending.data ?? []) waiting.set(a.course_id, (waiting.get(a.course_id) ?? 0) + 1);
  const rows = ((courses.data ?? []) as Course[]).map((c) => ({ ...c, category: catName.get(c.category_id) ?? "", waiting: waiting.get(c.id) ?? 0 }));
  return (
    <>
      <PageHeader
        title="Manage courses"
        description="Create, publish and cancel courses, and see seats at a glance."
        actions={
          <>
            <ExportMenu report="courses" />
            <Button render={<Link href="/admin/courses/new" />}><Plus /> New course</Button>
          </>
        }
      />
      <AdminCourseTable rows={rows} categories={[...catName.entries()].map(([value, label]) => ({ value, label }))} />
    </>
  );
}
