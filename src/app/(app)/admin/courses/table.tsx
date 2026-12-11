"use client";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data-table";
import { CourseStateBadge, Pill } from "@/components/status-badge";
import { COURSE_STATE, courseState } from "@/lib/labels";
import { dateRange, fmtMoney, todaySG } from "@/lib/format";
import type { Course } from "@/lib/types";

type Row = Course & { category: string; waiting: number };

export function AdminCourseTable({ rows, categories }: { rows: Row[]; categories: { value: string; label: string }[] }) {
  const today = todaySG();
  const columns: Column<Row>[] = [
    {
      key: "title",
      header: "Course",
      sort: (r) => r.title,
      cell: (r) => (
        <div className="grid">
          <Link href={`/admin/courses/${r.id}`} className="font-medium text-primary hover:underline">{r.title}</Link>
          <span className="text-xs text-muted-foreground">{r.code} · {r.category}{r.is_mandatory ? " · Mandatory" : ""}</span>
        </div>
      ),
    },
    { key: "dates", header: "Dates", hideBelow: "md", sort: (r) => r.start_date, cell: (r) => <span className="whitespace-nowrap">{dateRange(r.start_date, r.end_date)}</span> },
    {
      key: "seats",
      header: "Seats",
      align: "right",
      sort: (r) => r.seats_taken / r.max_participants,
      cell: (r) => (
        <div className="grid justify-items-end">
          <span className="tabular-nums">{r.seats_taken} / {r.max_participants}</span>
          {r.waiting > 0 && <span className="text-xs text-muted-foreground">{r.waiting} awaiting decision or on waiting list</span>}
        </div>
      ),
    },
    { key: "fee", header: "Fee", hideBelow: "lg", align: "right", sort: (r) => Number(r.fee), cell: (r) => (Number(r.fee) ? fmtMoney(r.fee) : "Free") },
    { key: "state", header: "Status", sort: (r) => courseState(r, today), cell: (r) => <div className="flex flex-wrap gap-1"><CourseStateBadge state={courseState(r, today)} />{r.delivery === "external" && <Pill tone="neutral">External</Pill>}</div> },
  ];
  return (
    <DataTable
      caption="Courses"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      search={(r) => `${r.title} ${r.code} ${r.provider} ${r.venue}`}
      searchPlaceholder="Search by title, code, provider or venue"
      filters={[
        { key: "state", label: "Status", options: Object.entries(COURSE_STATE).map(([value, s]) => ({ value, label: s.label })), match: (r, v) => courseState(r, today) === v },
        { key: "cat", label: "Category", options: categories, match: (r, v) => r.category_id === v },
        { key: "type", label: "Type", options: [{ value: "internal", label: "Internal" }, { value: "external", label: "External" }], match: (r, v) => r.delivery === v },
      ]}
      initialSort={{ key: "dates", dir: "desc" }}
      empty={{ title: "No courses yet", body: "Create the first course with New course." }}
    />
  );
}
