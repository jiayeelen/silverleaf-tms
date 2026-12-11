import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Pill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { addDays, dateRange, todaySG } from "@/lib/format";
import type { Course } from "@/lib/types";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendanceListPage() {
  await requireViewer("hr");
  const supabase = await createClient();
  const today = todaySG();
  const { data: courses } = await supabase
    .from("courses")
    .select("id, code, title, start_date, end_date, venue, training_hours")
    .eq("status", "published")
    .lte("start_date", today)
    .gte("end_date", addDays(today, -400))
    .order("start_date", { ascending: false });
  const list = (courses ?? []) as Pick<Course, "id" | "code" | "title" | "start_date" | "end_date" | "venue" | "training_hours">[];
  const ids = list.map((c) => c.id);
  const [apps, recs] = ids.length
    ? await Promise.all([
        supabase.from("applications").select("course_id").in("course_id", ids).in("status", ["approved", "completed"]),
        supabase.from("training_records").select("course_id").in("course_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const count = (rows: { course_id: string | null }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) if (r.course_id) m.set(r.course_id, (m.get(r.course_id) ?? 0) + 1);
    return m;
  };
  const participants = count(apps.data);
  const recorded = count(recs.data);
  const rows = list.filter((c) => (participants.get(c.id) ?? 0) > 0);
  const outstanding = rows.filter((c) => (recorded.get(c.id) ?? 0) < (participants.get(c.id) ?? 0));

  return (
    <>
      <PageHeader title="Attendance" description={`Courses that have started, with confirmed participants. ${outstanding.length} still need attendance.`} />
      {rows.length === 0 ? (
        <EmptyState title="No courses to mark">Courses appear here once they start and have confirmed participants.</EmptyState>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((c) => {
            const p = participants.get(c.id) ?? 0;
            const r = Math.min(recorded.get(c.id) ?? 0, p);
            const done = r >= p;
            return (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="grid">
                  <span className="font-medium">{c.title}</span>
                  <span className="text-xs text-muted-foreground">{c.code} · {dateRange(c.start_date, c.end_date)} · {c.venue}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Pill tone={done ? "success" : c.end_date < today ? "warning" : "info"}>{done ? "All recorded" : `${r} of ${p} recorded`}</Pill>
                  <Button size="sm" variant={done ? "outline" : "default"} render={<Link href={`/admin/attendance/${c.id}`} />}>{done ? "Review" : "Mark attendance"}</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
