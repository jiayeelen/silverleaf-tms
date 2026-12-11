import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { CourseCatalogue } from "./catalogue";
import type { AppStatus, Course } from "@/lib/types";

export const metadata: Metadata = { title: "Course catalogue" };

export default async function CoursesPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const [courses, categories, mine, requirements] = await Promise.all([
    supabase.from("courses").select("*").neq("status", "draft").order("start_date"),
    supabase.from("training_categories").select("id, name").order("name"),
    supabase.from("applications").select("course_id, status").eq("employee_id", viewer.employee.id).in("status", ["pending_ro", "pending_hod", "approved", "waitlisted", "completed"]),
    supabase.from("mandatory_requirements").select("id, name"),
  ]);
  const myStatus: Record<string, AppStatus> = {};
  for (const a of mine.data ?? []) myStatus[a.course_id] = a.status;
  const emp = viewer.employee;
  const rows = ((courses.data ?? []) as Course[]).map((c) => ({
    ...c,
    eligible:
      (c.target_department_ids.length === 0 || c.target_department_ids.includes(emp.department_id)) &&
      (c.target_job_role_ids.length === 0 || (emp.job_role_id !== null && c.target_job_role_ids.includes(emp.job_role_id))),
    myStatus: myStatus[c.id] ?? null,
  }));
  return (
    <>
      <PageHeader title="Course catalogue" description="Browse training, check seats and deadlines, and apply. Mandatory courses keep your certifications current." />
      <CourseCatalogue courses={rows} categories={categories.data ?? []} requirements={requirements.data ?? []} />
    </>
  );
}
