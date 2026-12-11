"use client";
import { useState } from "react";
import Link from "next/link";
import { CalendarDays, List } from "lucide-react";
import { DataTable, type Column, type Filter } from "@/components/data-table";
import { MonthCalendar } from "@/components/month-calendar";
import { AppStatusBadge, CourseStateBadge, Pill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { courseState, COURSE_STATE } from "@/lib/labels";
import { dateRange, fmtDate, fmtHours, fmtMoney, fmtTime } from "@/lib/format";
import type { AppStatus, Course, NamedRow } from "@/lib/types";

type Row = Course & { eligible: boolean; myStatus: AppStatus | null };

export function CourseCatalogue({ courses, categories, requirements }: { courses: Row[]; categories: NamedRow[]; requirements: NamedRow[] }) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const cat = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const req = Object.fromEntries(requirements.map((r) => [r.id, r.name]));

  const columns: Column<Row>[] = [
    {
      key: "title",
      header: "Course",
      sort: (r) => r.title,
      cell: (r) => (
        <div className="grid grid-cols-1 gap-1">
          <Link href={`/courses/${r.id}`} className="font-medium text-primary hover:underline">{r.title}</Link>
          <span className="text-xs text-muted-foreground">
            {r.code} · {r.provider}
          </span>
          <div className="flex flex-wrap gap-1">
            {r.is_mandatory && <Pill tone="info">Mandatory{r.requirement_id && req[r.requirement_id] ? `: ${req[r.requirement_id]}` : ""}</Pill>}
            {!r.eligible && <Pill tone="muted">Not open to your department or role</Pill>}
            {r.myStatus && <AppStatusBadge status={r.myStatus} />}
          </div>
        </div>
      ),
    },
    { key: "date", header: "Date and time", sort: (r) => r.start_date, cell: (r) => <div className="whitespace-nowrap">{dateRange(r.start_date, r.end_date)}<div className="text-xs text-muted-foreground">{fmtTime(r.start_time)}–{fmtTime(r.end_time)}</div></div> },
    { key: "category", header: "Category", hideBelow: "lg", sort: (r) => cat[r.category_id] ?? "", cell: (r) => <div>{cat[r.category_id]}<div className="text-xs text-muted-foreground capitalize">{r.delivery}</div></div> },
    { key: "seats", header: "Seats", hideBelow: "md", align: "right", sort: (r) => r.max_participants - r.seats_taken, cell: (r) => <span>{Math.max(0, r.max_participants - r.seats_taken)} of {r.max_participants}</span> },
    { key: "deadline", header: "Apply by", hideBelow: "md", sort: (r) => r.registration_deadline, cell: (r) => fmtDate(r.registration_deadline) },
    { key: "fee", header: "Fee", hideBelow: "lg", align: "right", sort: (r) => Number(r.fee), cell: (r) => <div>{Number(r.fee) ? fmtMoney(r.fee) : "Free"}<div className="text-xs text-muted-foreground">{fmtHours(r.training_hours)}</div></div> },
    { key: "state", header: "Status", sort: (r) => courseState(r), cell: (r) => <CourseStateBadge state={courseState(r)} /> },
  ];

  const filters: Filter<Row>[] = [
    { key: "cat", label: "Category", options: categories.map((c) => ({ value: c.id, label: c.name })), match: (r, v) => r.category_id === v },
    {
      key: "state",
      label: "Status",
      options: (["open", "full", "closed", "in_progress", "ended", "cancelled"] as const).map((s) => ({ value: s, label: COURSE_STATE[s].label })),
      match: (r, v) => courseState(r) === v,
    },
    { key: "type", label: "Type", options: [{ value: "mandatory", label: "Mandatory" }, { value: "optional", label: "Optional" }, { value: "internal", label: "Internal" }, { value: "external", label: "External" }], match: (r, v) => (v === "mandatory" ? r.is_mandatory : v === "optional" ? !r.is_mandatory : r.delivery === v) },
    { key: "eligible", label: "Availability", options: [{ value: "yes", label: "Open to me" }, { value: "applied", label: "I have applied" }], match: (r, v) => (v === "yes" ? r.eligible : r.myStatus !== null) },
  ];

  const toggle = (
    <div className="flex rounded-lg border p-0.5" role="group" aria-label="View">
      <Button size="sm" variant={view === "list" ? "secondary" : "ghost"} aria-pressed={view === "list"} onClick={() => setView("list")}><List /> List</Button>
      <Button size="sm" variant={view === "calendar" ? "secondary" : "ghost"} aria-pressed={view === "calendar"} onClick={() => setView("calendar")}><CalendarDays /> Calendar</Button>
    </div>
  );

  if (view === "calendar") {
    return (
      <div className="grid grid-cols-1 gap-3">
        <div className="flex justify-end">{toggle}</div>
        <MonthCalendar
          events={courses.filter((c) => c.status !== "cancelled").map((c) => {
            const s = courseState(c);
            return {
              id: c.id, title: c.title, start: c.start_date, end: c.end_date, startTime: c.start_time, endTime: c.end_time, href: `/courses/${c.id}`,
              tone: c.myStatus ? "success" : s === "open" ? "info" : s === "full" ? "warning" : "muted",
              meta: c.venue,
            };
          })}
        />
        <p className="text-xs text-muted-foreground">Blue: open for applications. Green: you have applied. Amber: full, waiting list only. Grey: closed or ended.</p>
      </div>
    );
  }

  return (
    <DataTable
      caption="Training courses"
      rows={courses}
      columns={columns}
      rowKey={(r) => r.id}
      search={(r) => `${r.title} ${r.code} ${r.provider} ${r.venue} ${r.description}`}
      searchPlaceholder="Search courses, providers, venues"
      filters={filters}
      initialSort={{ key: "date", dir: "asc" }}
      toolbar={toggle}
      empty={{ title: "No courses published yet", body: "HR publishes courses here. Check back soon." }}
    />
  );
}
