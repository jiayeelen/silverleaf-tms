import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { AppStatusBadge, CourseStateBadge, Pill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { APP_STATUS, courseState } from "@/lib/labels";
import { dateRange, fmtDate, fmtHours, fmtMoney, fmtTime, todaySG } from "@/lib/format";
import type { Application, Course } from "@/lib/types";
import { ApplyButton } from "./apply-button";

export const metadata: Metadata = { title: "Course details" };

export default async function CoursePage({ params }: PageProps<"/courses/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await requireViewer();
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const course = data as Course;
  const [cat, req, depts, roles, mine] = await Promise.all([
    supabase.from("training_categories").select("name").eq("id", course.category_id).maybeSingle(),
    course.requirement_id ? supabase.from("mandatory_requirements").select("name").eq("id", course.requirement_id).maybeSingle() : Promise.resolve({ data: null }),
    course.target_department_ids.length ? supabase.from("departments").select("name").in("id", course.target_department_ids) : Promise.resolve({ data: [] }),
    course.target_job_role_ids.length ? supabase.from("job_roles").select("name").in("id", course.target_job_role_ids) : Promise.resolve({ data: [] }),
    supabase.from("applications").select("*").eq("course_id", id).eq("employee_id", viewer.employee.id).order("submitted_at", { ascending: false }),
  ]);
  const myApps = (mine.data ?? []) as Application[];
  const active = myApps.find((a) => ["pending_ro", "pending_hod", "approved", "waitlisted", "completed"].includes(a.status));
  const state = courseState(course);
  const emp = viewer.employee;
  const eligible =
    (course.target_department_ids.length === 0 || course.target_department_ids.includes(emp.department_id)) &&
    (course.target_job_role_ids.length === 0 || (emp.job_role_id !== null && course.target_job_role_ids.includes(emp.job_role_id)));
  const seatsLeft = Math.max(0, course.max_participants - course.seats_taken);
  const canApply = !active && eligible && (state === "open" || state === "full");

  let blocked: string | null = null;
  if (!active && !canApply) {
    if (!eligible) blocked = "This course is only open to selected departments or job roles.";
    else if (state === "closed") blocked = `Registration closed on ${fmtDate(course.registration_deadline)}.`;
    else if (state === "in_progress" || state === "ended") blocked = "This course has already started.";
    else if (state === "cancelled") blocked = `This course was cancelled${course.cancelled_reason ? `: ${course.cancelled_reason}` : "."}`;
    else if (state === "draft") blocked = "This course is a draft and not yet open for applications.";
  }

  const facts: [string, React.ReactNode][] = [
    ["Course ID", course.code],
    ["Category", cat.data?.name ?? "–"],
    ["Training type", <span key="t" className="capitalize">{course.delivery}, {course.is_mandatory ? "mandatory" : "optional"}</span>],
    ["Provider", course.provider],
    ["Dates", dateRange(course.start_date, course.end_date)],
    ["Time", `${fmtTime(course.start_time)}–${fmtTime(course.end_time)}`],
    ["Venue", course.venue],
    ["Training hours", fmtHours(course.training_hours)],
    ["Course fee", Number(course.fee) ? `${fmtMoney(course.fee)} (charged to your department's budget)` : "Free"],
    ["Seats", `${seatsLeft} of ${course.max_participants} available`],
    ["Apply by", fmtDate(course.registration_deadline)],
    ["Certificate", course.certificate_validity_months ? `Valid for ${course.certificate_validity_months} months` : "No expiry"],
    ["Open to", [depts.data?.map((d) => d.name).join(", ") || "All departments", roles.data?.length ? roles.data.map((r) => r.name).join(", ") : null].filter(Boolean).join("; ")],
  ];
  if (req.data) facts.splice(3, 0, ["Fulfils requirement", req.data.name]);

  return (
    <>
      <PageHeader
        title={course.title}
        description={<span className="flex flex-wrap items-center gap-2"><CourseStateBadge state={state} />{course.is_mandatory && <Pill tone="info">Mandatory</Pill>}</span>}
        actions={viewer.isHR && <Button variant="outline" render={<Link href={`/admin/courses/${course.id}`} />}><Pencil /> Edit course</Button>}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-6">
          <section className="rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold">About this course</h2>
            <p className="mt-2 max-w-[75ch] text-sm whitespace-pre-line text-muted-foreground">{course.description || "No description provided."}</p>
          </section>
          <section className="rounded-lg border bg-card">
            <dl className="divide-y text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[150px_1fr] gap-3 px-4 py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        <aside className="grid content-start gap-4">
          <section className="rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold">Your application</h2>
            {active ? (
              <div className="mt-3 grid gap-3">
                <AppStatusBadge status={active.status} />
                <p className="text-sm text-muted-foreground">Submitted {fmtDate(active.submitted_at.slice(0, 10))}.</p>
                <Button variant="outline" render={<Link href={`/applications/${active.id}`} />}>View progress and history</Button>
              </div>
            ) : canApply ? (
              <div className="mt-3 grid gap-3">
                <p className="text-sm text-muted-foreground">
                  {seatsLeft > 0
                    ? "Applying holds a seat for you while your reporting officer and head of department review it."
                    : "The course is full. You can join the waiting list; seats are offered in the order people joined."}
                </p>
                <ApplyButton courseId={course.id} title={course.title} full={seatsLeft === 0} fee={Number(course.fee)} />
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">{blocked}</p>
            )}
            {myApps.filter((a) => a !== active).length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Earlier applications: {myApps.filter((a) => a !== active).map((a) => APP_STATUS[a.status].label.toLowerCase()).join(", ")}.
              </p>
            )}
          </section>
          {course.start_date > todaySG() && (
            <p className="px-1 text-xs text-muted-foreground">
              Applications are checked for clashes with other training you have applied for, and for duplicates.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
