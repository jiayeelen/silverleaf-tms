"use client";
import { Section, Stat } from "@/components/page-header";
import { AttendanceBar, HorizontalBars, MonthlyBars } from "@/components/charts";
import { fmtHours, fmtMoney, fmtPercent } from "@/lib/format";
import type { DashboardStats } from "@/lib/types";

/** Figures, charts and the department table for the HR dashboard and the HOD department page. */
export function StatsView({ s, showDepartments = true, hr = false }: { s: DashboardStats; showDepartments?: boolean; hr?: boolean }) {
  const moneyAxis = (n: number) => (n >= 1000 ? `S$${Math.round(n / 1000)}k` : `S$${n}`);
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Employees" value={s.total_employees} href={hr ? "/admin/employees" : undefined} />
        <Stat label="Courses in period" value={s.total_courses} href={hr ? "/admin/courses" : undefined} />
        <Stat label="Upcoming sessions" value={s.upcoming_sessions} note="Starting from today" />
        <Stat label="Pending approvals" value={s.pending_approvals} note={`${s.pending_ro} with ROs, ${s.pending_hod} with HODs`} tone={s.pending_approvals ? "warning" : undefined} />
        <Stat label="Training hours" value={fmtHours(s.total_training_hours)} note="Recorded in period" />
        <Stat label="Attendance rate" value={fmtPercent(s.attendance_rate)} />
        <Stat label="Mandatory compliance" value={fmtPercent(s.compliance_rate)} note={`${s.compliance_ok} of ${s.compliance_total} requirements met`} tone={s.compliance_rate !== null && s.compliance_rate < 80 ? "danger" : "success"} />
        <Stat label="Outstanding mandatory" value={s.outstanding_mandatory} note="Pending or expired" tone={s.outstanding_mandatory ? "danger" : undefined} />
        <Stat label="Certificates expiring" value={s.expiring_certificates} note={`${s.expired_certificates} already expired`} tone={s.expiring_certificates ? "warning" : undefined} />
        <Stat label="Training budget" value={fmtMoney(s.budget, true)} note="Budget years in period" />
        <Stat label="Expenditure" value={fmtMoney(s.expenditure, true)} note={`Net of ${fmtMoney(s.grants, true)} grants`} />
        <Stat label="Remaining budget" value={fmtMoney(s.remaining_budget, true)} note={`After ${fmtMoney(s.committed, true)} approved, not invoiced`} tone={s.remaining_budget < 0 ? "danger" : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Training hours by month" description="Actual hours recorded at attendance">
          <MonthlyBars data={s.monthly} dataKey="hours" format={(n) => `${Math.round(n)} h`} label="Bar chart of training hours by month" />
        </Section>
        <Section title="Training expenditure by month" description="Net of grants, by invoice date">
          <MonthlyBars data={s.monthly} dataKey="spend" format={moneyAxis} label="Bar chart of training expenditure by month" />
        </Section>
        {showDepartments && (
          <Section title="Participation by department" description="Share of staff who attended at least one course in the period">
            <HorizontalBars
              data={s.departments.map((d) => ({ name: d.name, value: d.headcount ? Math.round((d.participants / d.headcount) * 100) : 0 }))}
              format={(n) => `${n}%`}
              max={100}
              label="Bar chart of participation rate by department"
            />
          </Section>
        )}
        <Section title="Hours by category">
          {s.categories.length ? (
            <HorizontalBars data={s.categories.map((c) => ({ name: c.name, value: Number(c.hours) }))} format={(n) => `${n} h`} label="Bar chart of training hours by category" />
          ) : (
            <p className="text-sm text-muted-foreground">No hours recorded in this period.</p>
          )}
        </Section>
        <Section title="Attendance" description="All attendance records in the period">
          <AttendanceBar counts={s.attendance_counts} />
        </Section>
      </div>

      {showDepartments && (
        <Section title="Department summary" description="The figures behind the charts">
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Training participation, hours and compliance by department</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Department</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Staff</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Participants</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Participation</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Hours</th>
                  <th scope="col" className="py-2 text-right font-medium">Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {s.departments.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 pr-3">{d.name}</td>
                    <td className="py-2 pr-3 text-right">{d.headcount}</td>
                    <td className="py-2 pr-3 text-right">{d.participants}</td>
                    <td className="py-2 pr-3 text-right">{d.headcount ? fmtPercent(Math.round((d.participants / d.headcount) * 1000) / 10) : "–"}</td>
                    <td className="py-2 pr-3 text-right">{fmtHours(d.hours)}</td>
                    <td className="py-2 text-right">{fmtPercent(d.compliance_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}
