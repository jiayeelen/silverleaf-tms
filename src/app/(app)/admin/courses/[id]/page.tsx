import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDirectory } from "@/lib/queries";
import { PageHeader, Section, EmptyState } from "@/components/page-header";
import { AppStatusBadge, CourseStateBadge, Pill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { courseState } from "@/lib/labels";
import { fmtDate, fmtMoney, todaySG } from "@/lib/format";
import type { Application, Course } from "@/lib/types";
import { CourseForm } from "../course-form";
import { courseFormOptions } from "../options";
import { CourseActions } from "./actions";

export const metadata: Metadata = { title: "Edit course" };

export default async function AdminCoursePage({ params }: PageProps<"/admin/courses/[id]">) {
  await requireViewer("hr");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: course }, { data: apps }, opts, people] = await Promise.all([
    supabase.from("courses").select("*").eq("id", id).maybeSingle(),
    supabase.from("applications").select("*").eq("course_id", id).order("submitted_at"),
    courseFormOptions(),
    getDirectory(supabase),
  ]);
  if (!course) notFound();
  const c = course as Course;
  const list = (apps ?? []) as Application[];
  const today = todaySG();
  const state = courseState(c, today);
  const order = ["approved", "completed", "pending_hod", "pending_ro", "waitlisted", "rejected", "withdrawn"];
  list.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || (a.waitlisted_at ?? a.submitted_at).localeCompare(b.waitlisted_at ?? b.submitted_at));
  const confirmed = list.filter((a) => a.status === "approved" || a.status === "completed").length;
  const notified = list.filter((a) => ["pending_ro", "pending_hod", "approved", "waitlisted"].includes(a.status)).length;
  let wl = 0;

  return (
    <>
      <PageHeader
        title={c.title}
        description={<span className="inline-flex flex-wrap items-center gap-2">{c.code} <CourseStateBadge state={state} /> {c.status === "cancelled" && c.cancelled_reason && <span>Reason: {c.cancelled_reason}</span>}</span>}
        actions={<CourseActions course={c} hasApplications={list.length > 0} notified={notified} started={c.end_date < today} />}
      />
      <div className="grid gap-6 2xl:grid-cols-[1fr_26rem]">
        <div>
          {c.status === "cancelled" ? (
            <EmptyState title="This course is cancelled">Cancelled courses cannot be edited or reopened. Create a new course instead.</EmptyState>
          ) : (
            <CourseForm course={c} locked={list.length > 0} {...opts} />
          )}
        </div>
        <Section
          title="Participants"
          description={`${confirmed} confirmed · ${c.seats_taken} of ${c.max_participants} seats held`}
          actions={c.start_date <= today && c.status === "published" ? <Button size="sm" variant="outline" render={<Link href={`/admin/attendance/${c.id}`} />}>Mark attendance</Button> : undefined}
          className="self-start"
        >
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">No applications yet.</p>
          ) : (
            <ul className="divide-y">
              {list.map((a) => {
                const p = people.get(a.employee_id);
                const pos = a.status === "waitlisted" ? ++wl : null;
                return (
                  <li key={a.id} className="flex items-start justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <div className="grid min-w-0">
                      <Link href={`/applications/${a.id}`} className="truncate text-sm font-medium text-primary hover:underline">{p?.full_name ?? "Employee"}</Link>
                      <span className="truncate text-xs text-muted-foreground">{p?.designation} · applied {fmtDate(a.submitted_at.slice(0, 10))}{Number(a.cost) ? ` · ${fmtMoney(a.cost)}` : ""}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {pos && <Pill tone="neutral">#{pos}</Pill>}
                      <AppStatusBadge status={a.status} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
