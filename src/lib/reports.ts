import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/auth";
import { APPLICATION_SELECT, getDirectory, type AppCourse } from "@/lib/queries";
import { APP_STATUS, ATTENDANCE, COMPLIANCE, EXPENDITURE_KIND, PAYMENT, courseState, COURSE_STATE } from "@/lib/labels";
import { fmtDate, fmtDateTime, fmtHours, fmtMoney, fmtPercent, todaySG } from "@/lib/format";
import type { Report } from "@/lib/export";
import type { Application, BudgetSummary, ComplianceRow, Course, DashboardStats, Employee, Expenditure, TrainingRecord } from "@/lib/types";

type Client = Awaited<ReturnType<typeof createClient>>;
type Params = URLSearchParams;

export const REPORTS = {
  dashboard: { label: "Training summary", description: "Headline figures and participation, hours and compliance by department.", hrOnly: true },
  courses: { label: "Courses", description: "All courses with dates, seats, fees and status.", hrOnly: true },
  applications: { label: "Applications", description: "Every application with status, approvers and cost.", hrOnly: true },
  records: { label: "Training records", description: "Attendance, hours and certificate dates for every employee.", hrOnly: true },
  compliance: { label: "Mandatory compliance", description: "Status of every mandatory requirement for every employee.", hrOnly: false },
  budget: { label: "Budget and expenditure", description: "Budget, spending, grants and invoices by department for a year.", hrOnly: false },
  employees: { label: "Employees", description: "Staff list with department, designation and reporting officer. Contains contact details.", hrOnly: true },
} as const;
export type ReportKey = keyof typeof REPORTS;

const uuid = /^[0-9a-f-]{36}$/i;
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const stamp = () => `Generated ${fmtDateTime(new Date().toISOString())} (Singapore time)`;

/** Builds a report with the caller's own permissions (row-level security applies). */
export async function buildReport(key: ReportKey, supabase: Client, viewer: Viewer, p: Params): Promise<Report<never> | { error: string; status: number }> {
  const meta = REPORTS[key];
  if (meta.hrOnly && !viewer.isHR) return { error: "Only HR administrators can export this report.", status: 403 };
  if (!meta.hrOnly && !viewer.isHR && !viewer.isHOD) return { error: "You do not have access to this report.", status: 403 };
  const dept = p.get("department");
  const department = dept && uuid.test(dept) ? dept : null;
  if (department && !viewer.isHR && !viewer.hodDepartments.some((d) => d.id === department)) return { error: "You can only export your own department.", status: 403 };
  const { data: depts } = await supabase.from("departments").select("id, name");
  const dn = new Map((depts ?? []).map((d) => [d.id, d.name as string]));
  const scope = department ? dn.get(department) ?? "Department" : viewer.isHR ? "All departments" : viewer.hodDepartments.map((d) => d.name).join(", ");
  const today = todaySG();

  switch (key) {
    case "dashboard": {
      const year = today.slice(0, 4);
      const from = isDate(p.get("from")) ? p.get("from")! : `${year}-01-01`;
      const to = isDate(p.get("to")) ? p.get("to")! : `${year}-12-31`;
      const { data, error } = await supabase.rpc("dashboard_stats", { p_from: from, p_to: to, p_department: department });
      if (error) return { error: error.message, status: 400 };
      const s = data as DashboardStats;
      const rows = s.departments;
      return {
        filename: `training-summary-${from}-to-${to}`,
        title: "Training summary",
        subtitle: `${scope} · ${fmtDate(from)} to ${fmtDate(to)} · ${stamp()}`,
        summary: [
          ["Employees", String(s.total_employees)],
          ["Courses in period", String(s.total_courses)],
          ["Upcoming sessions", String(s.upcoming_sessions)],
          ["Pending approvals", `${s.pending_approvals} (${s.pending_ro} RO, ${s.pending_hod} HOD)`],
          ["Training hours", fmtHours(s.total_training_hours)],
          ["Attendance rate", fmtPercent(s.attendance_rate)],
          ["Mandatory compliance", `${fmtPercent(s.compliance_rate)} (${s.compliance_ok} of ${s.compliance_total})`],
          ["Certificates expiring / expired", `${s.expiring_certificates} / ${s.expired_certificates}`],
          ["Budget", fmtMoney(s.budget)],
          ["Expenditure (net of grants)", fmtMoney(s.expenditure)],
          ["Grants", fmtMoney(s.grants)],
          ["Remaining budget", fmtMoney(s.remaining_budget)],
        ],
        columns: [
          { header: "Department", value: (r: (typeof rows)[number]) => r.name, width: 30 },
          { header: "Staff", type: "number", value: (r: (typeof rows)[number]) => r.headcount },
          { header: "Participants", type: "number", value: (r: (typeof rows)[number]) => r.participants },
          { header: "Participation %", type: "percent", value: (r: (typeof rows)[number]) => (r.headcount ? Math.round((r.participants / r.headcount) * 1000) / 10 : null) },
          { header: "Hours", type: "hours", value: (r: (typeof rows)[number]) => r.hours },
          { header: "Compliance %", type: "percent", value: (r: (typeof rows)[number]) => r.compliance_rate },
        ],
        rows: rows as never[],
      } as Report<never>;
    }
    case "courses": {
      const { data } = await supabase.from("courses").select("*").order("start_date", { ascending: false });
      const { data: cats } = await supabase.from("training_categories").select("id, name");
      const cn = new Map((cats ?? []).map((c) => [c.id, c.name as string]));
      const rows = (data ?? []) as Course[];
      return report("courses", "Courses", `${stamp()}`, rows, [
        { header: "Code", value: (r) => r.code, width: 14 },
        { header: "Title", value: (r) => r.title, width: 36 },
        { header: "Category", value: (r) => cn.get(r.category_id) },
        { header: "Type", value: (r) => (r.delivery === "internal" ? "Internal" : "External") },
        { header: "Mandatory", value: (r) => (r.is_mandatory ? "Yes" : "No") },
        { header: "Provider", value: (r) => r.provider },
        { header: "Start", type: "date", value: (r) => r.start_date },
        { header: "End", type: "date", value: (r) => r.end_date },
        { header: "Venue", value: (r) => r.venue },
        { header: "Seats taken", type: "number", value: (r) => r.seats_taken },
        { header: "Max", type: "number", value: (r) => r.max_participants },
        { header: "Fee", type: "money", value: (r) => r.fee },
        { header: "Hours", type: "hours", value: (r) => r.training_hours },
        { header: "Status", value: (r) => COURSE_STATE[courseState(r, today)].label },
      ]);
    }
    case "applications": {
      let q = supabase.from("applications").select(APPLICATION_SELECT).order("submitted_at", { ascending: false });
      if (department) q = q.eq("department_id", department);
      const [{ data }, people] = await Promise.all([q, getDirectory(supabase)]);
      const rows = (data ?? []) as (Application & { course: AppCourse })[];
      const n = (id: string | null) => (id ? people.get(id)?.full_name ?? "" : "");
      return report("applications", "Training applications", `${scope} · ${stamp()}`, rows, [
        { header: "Employee", value: (r) => n(r.employee_id), width: 26 },
        { header: "Department", value: (r) => dn.get(r.department_id) },
        { header: "Course", value: (r) => r.course.title, width: 34 },
        { header: "Start", type: "date", value: (r) => r.course.start_date },
        { header: "Status", value: (r) => APP_STATUS[r.status].label },
        { header: "Reporting officer", value: (r) => n(r.ro_id) },
        { header: "Head of department", value: (r) => n(r.hod_id) || "HR" },
        { header: "Cost", type: "money", value: (r) => r.cost },
        { header: "Submitted", type: "date", value: (r) => r.submitted_at.slice(0, 10) },
      ]);
    }
    case "records": {
      const [{ data }, { data: emps }] = await Promise.all([
        supabase.from("training_records").select("*").order("end_date", { ascending: false }),
        supabase.from("employees").select("id, full_name, employee_no, department_id"),
      ]);
      const e = new Map((emps ?? []).map((x) => [x.id, x]));
      let rows = (data ?? []) as TrainingRecord[];
      if (department) rows = rows.filter((r) => e.get(r.employee_id)?.department_id === department);
      return report("training-records", "Training records", `${scope} · ${stamp()}`, rows, [
        { header: "Employee no.", value: (r) => e.get(r.employee_id)?.employee_no, width: 14 },
        { header: "Employee", value: (r) => e.get(r.employee_id)?.full_name, width: 26 },
        { header: "Department", value: (r) => dn.get(e.get(r.employee_id)?.department_id ?? "") },
        { header: "Training", value: (r) => r.title, width: 34 },
        { header: "Provider", value: (r) => r.provider },
        { header: "Start", type: "date", value: (r) => r.start_date },
        { header: "End", type: "date", value: (r) => r.end_date },
        { header: "Attendance", value: (r) => ATTENDANCE[r.attendance].label },
        { header: "Hours", type: "hours", value: (r) => r.actual_hours },
        { header: "Certificate issued", type: "date", value: (r) => r.certificate_issued_on },
        { header: "Certificate expires", type: "date", value: (r) => r.certificate_expires_on },
        { header: "PDF on file", value: (r) => (r.certificate_path ? "Yes" : "No") },
      ]);
    }
    case "compliance": {
      const { data, error } = await supabase.rpc("get_compliance", { p_department: department });
      if (error) return { error: error.message, status: 400 };
      const rows = (data ?? []) as ComplianceRow[];
      const ok = rows.filter((r) => r.status === "completed" || r.status === "expiring").length;
      return {
        ...report("mandatory-compliance", "Mandatory training compliance", `${scope} · ${stamp()}`, rows, [
          { header: "Employee no.", value: (r) => r.employee_no, width: 14 },
          { header: "Employee", value: (r) => r.employee_name, width: 26 },
          { header: "Department", value: (r) => r.department_name },
          { header: "Designation", value: (r) => r.designation },
          { header: "Requirement", value: (r) => r.requirement_name, width: 30 },
          { header: "Status", value: (r) => `${COMPLIANCE[r.status].label}${r.is_overdue ? " (overdue)" : ""}` },
          { header: "Completed", type: "date", value: (r) => r.completed_on },
          { header: "Due or expires", type: "date", value: (r) => r.due_date },
          { header: "Registered for a course", value: (r) => (r.is_registered ? "Yes" : "No") },
        ]),
        summary: [
          ["Requirements met", `${ok} of ${rows.length}`],
          ["Compliance", fmtPercent(rows.length ? Math.round((ok / rows.length) * 1000) / 10 : null)],
          ["Overdue or expired", String(rows.filter((r) => r.is_overdue || r.status === "expired").length)],
        ],
      };
    }
    case "budget": {
      const y = Number(p.get("year"));
      const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : Number(today.slice(0, 4));
      const { data, error } = await supabase.rpc("budget_summary", { p_year: year });
      if (error) return { error: error.message, status: 400 };
      let sums = (data ?? []) as BudgetSummary[];
      if (department) sums = sums.filter((s) => s.department_id === department);
      const total = (k: keyof BudgetSummary) => sums.reduce((a, s) => a + Number(s[k]), 0);
      let exps: Expenditure[] = [];
      if (viewer.isHR || viewer.isHOD) {
        let q = supabase.from("expenditures").select("*").eq("fiscal_year", year).order("invoice_date", { ascending: false });
        if (department) q = q.eq("department_id", department);
        exps = ((await q).data ?? []) as Expenditure[];
      }
      const rows = [
        ...sums.map((s) => ({ kind: "Budget" as const, s })),
        ...exps.map((x) => ({ kind: "Expenditure" as const, x })),
      ];
      type R = (typeof rows)[number];
      return {
        ...report(`budget-${year}`, `Training budget ${year}`, `${scope} · ${stamp()}`, rows, [
          { header: "Line", value: (r: R) => r.kind },
          { header: "Department", value: (r: R) => (r.kind === "Budget" ? r.s.department_name : dn.get(r.x.department_id)), width: 26 },
          { header: "Description", value: (r: R) => (r.kind === "Budget" ? "Annual budget" : `${EXPENDITURE_KIND[r.x.kind]}: ${r.x.description}`), width: 36 },
          { header: "Invoice", value: (r: R) => (r.kind === "Expenditure" ? r.x.invoice_no : null) },
          { header: "Invoice date", type: "date", value: (r: R) => (r.kind === "Expenditure" ? r.x.invoice_date : null) },
          { header: "Payment", value: (r: R) => (r.kind === "Expenditure" ? PAYMENT[r.x.payment_status].label : null) },
          { header: "Budget / amount", type: "money", value: (r: R) => (r.kind === "Budget" ? r.s.budget : r.x.amount) },
          { header: "Grant", type: "money", value: (r: R) => (r.kind === "Budget" ? r.s.grants : r.x.grant_amount) },
          { header: "Spent (net)", type: "money", value: (r: R) => (r.kind === "Budget" ? r.s.actual_spend : null) },
          { header: "Committed", type: "money", value: (r: R) => (r.kind === "Budget" ? r.s.committed_uninvoiced : null) },
          { header: "Remaining", type: "money", value: (r: R) => (r.kind === "Budget" ? r.s.remaining : null) },
        ]),
        summary: [
          ["Budget", fmtMoney(total("budget"))],
          ["Approved costs", fmtMoney(total("approved_cost"))],
          ["Spent (net of grants)", fmtMoney(total("actual_spend"))],
          ["Grants", fmtMoney(total("grants"))],
          ["Approved, not invoiced", fmtMoney(total("committed_uninvoiced"))],
          ["Awaiting approval", fmtMoney(total("pending_cost"))],
          ["Remaining", fmtMoney(total("remaining"))],
        ],
      };
    }
    case "employees": {
      let q = supabase.from("employees").select("*").order("full_name");
      if (department) q = q.eq("department_id", department);
      const [{ data }, { data: roles }] = await Promise.all([q, supabase.from("job_roles").select("id, name")]);
      const rn = new Map((roles ?? []).map((r) => [r.id, r.name as string]));
      const rows = (data ?? []) as Employee[];
      const en = new Map(rows.map((r) => [r.id, r.full_name]));
      return report("employees", "Employees", `${scope} · Confidential · ${stamp()}`, rows, [
        { header: "Employee no.", value: (r) => r.employee_no, width: 14 },
        { header: "Name", value: (r) => r.full_name, width: 26 },
        { header: "Email", value: (r) => r.email, width: 30 },
        { header: "Department", value: (r) => dn.get(r.department_id) },
        { header: "Job role", value: (r) => (r.job_role_id ? rn.get(r.job_role_id) : "") },
        { header: "Designation", value: (r) => r.designation },
        { header: "Reporting officer", value: (r) => (r.reporting_officer_id ? en.get(r.reporting_officer_id) : "") },
        { header: "Joined", type: "date", value: (r) => r.hire_date },
        { header: "Active", value: (r) => (r.is_active ? "Yes" : "No") },
        { header: "HR admin", value: (r) => (r.is_hr_admin ? "Yes" : "No") },
      ]);
    }
  }
}

function report<T>(filename: string, title: string, subtitle: string, rows: T[], columns: Report<T>["columns"]): Report<never> {
  return { filename, title, subtitle, rows, columns } as unknown as Report<never>;
}
