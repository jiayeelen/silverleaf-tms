"use client";
import { useState } from "react";
import { Loader2, Pencil, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect, FormError } from "@/components/form-controls";
import { useAction } from "@/components/use-action";
import { saveEmployee } from "@/app/actions/employees";
import { todaySG } from "@/lib/format";
import type { Employee, NamedRow } from "@/lib/types";
import { TempPasswordDialog } from "./temp-password";

export type EmployeeOptions = { departments: NamedRow[]; jobRoles: NamedRow[]; officers: NamedRow[]; canCreateLogins: boolean };

export function EmployeeDialog({ employee, departments, jobRoles, officers, canCreateLogins }: { employee: Employee | null } & EmployeeOptions) {
  const init = () => ({
    employee_no: employee?.employee_no ?? "",
    full_name: employee?.full_name ?? "",
    email: employee?.email ?? "",
    phone: employee?.phone ?? "",
    department_id: employee?.department_id ?? "",
    job_role_id: employee?.job_role_id ?? "",
    designation: employee?.designation ?? "",
    reporting_officer_id: employee?.reporting_officer_id ?? "",
    hire_date: employee?.hire_date ?? todaySG(),
    is_hr_admin: employee?.is_hr_admin ?? false,
  });
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(init);
  const [createLogin, setCreateLogin] = useState(canCreateLogins);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  const { pending, run } = useAction();
  const set = (k: keyof ReturnType<typeof init>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    setErrors({});
    setError(null);
    run(() => saveEmployee(employee?.id ?? null, v, !employee && createLogin), {
      onSuccess: (r) => {
        setOpen(false);
        if (r.data?.tempPassword) setTemp({ email: v.email, password: r.data.tempPassword });
      },
      onError: (r) => {
        setErrors(r.fieldErrors ?? {});
        setError(r.error);
      },
    });
  };

  return (
    <>
      {employee ? (
        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${employee.full_name}`} onClick={() => { setV(init()); setErrors({}); setError(null); setOpen(true); }}><Pencil /></Button>
      ) : (
        <Button onClick={() => { setV(init()); setErrors({}); setError(null); setOpen(true); }}><UserPlus /> Add employee</Button>
      )}
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{employee ? `Edit ${employee.full_name}` : "Add employee"}</DialogTitle>
            <DialogDescription>Use fictional or authorised data only. Contact details are visible to HR, the employee and their managers.</DialogDescription>
          </DialogHeader>
          <form className="grid max-h-[70vh] gap-3 overflow-y-auto pr-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" required error={errors.full_name}>{(p) => <Input {...p} value={v.full_name} onChange={set("full_name")} maxLength={120} autoComplete="off" />}</Field>
              <Field label="Employee number" required error={errors.employee_no}>{(p) => <Input {...p} value={v.employee_no} onChange={set("employee_no")} maxLength={20} autoComplete="off" />}</Field>
              <Field label="Work email" required error={errors.email} hint={employee?.user_id ? "Also changes the sign-in email" : undefined}>{(p) => <Input {...p} type="email" value={v.email} onChange={set("email")} autoComplete="off" />}</Field>
              <Field label="Phone" error={errors.phone}>{(p) => <Input {...p} type="tel" value={v.phone} onChange={set("phone")} autoComplete="off" />}</Field>
              <Field label="Department" required error={errors.department_id}>
                {(p) => (
                  <NativeSelect {...p} value={v.department_id} onChange={set("department_id")}>
                    <option value="">Choose a department</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Job role" error={errors.job_role_id}>
                {(p) => (
                  <NativeSelect {...p} value={v.job_role_id} onChange={set("job_role_id")}>
                    <option value="">None</option>
                    {jobRoles.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Designation" required error={errors.designation}>{(p) => <Input {...p} value={v.designation} onChange={set("designation")} maxLength={100} />}</Field>
              <Field label="Reporting officer" error={errors.reporting_officer_id} hint="Approves this person's training first">
                {(p) => (
                  <NativeSelect {...p} value={v.reporting_officer_id} onChange={set("reporting_officer_id")}>
                    <option value="">None</option>
                    {officers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Date joined" required error={errors.hire_date}>{(p) => <Input {...p} type="date" value={v.hire_date} onChange={set("hire_date")} />}</Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.is_hr_admin} onChange={(e) => setV((p) => ({ ...p, is_hr_admin: e.target.checked }))} />
              HR administrator (full access to all employee and training data)
            </label>
            {!employee && (
              <label className={`flex items-center gap-2 text-sm ${canCreateLogins ? "" : "text-muted-foreground"}`}>
                <input type="checkbox" className="size-4 accent-[var(--primary)]" disabled={!canCreateLogins} checked={createLogin} onChange={(e) => setCreateLogin(e.target.checked)} />
                {canCreateLogins ? "Create a sign-in with a temporary password" : "Sign-ins cannot be created: the service role key is not configured on the server"}
              </label>
            )}
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} {employee ? "Save" : "Add employee"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </>
  );
}
