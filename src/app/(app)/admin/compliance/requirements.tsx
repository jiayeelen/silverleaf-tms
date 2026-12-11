"use client";
import { useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, CheckboxList, FormError } from "@/components/form-controls";
import { Pill } from "@/components/status-badge";
import { useAction } from "@/components/use-action";
import { saveRequirement } from "@/app/actions/organisation";
import type { NamedRow, Requirement } from "@/lib/types";

export function RequirementsPanel({ requirements, departments, jobRoles }: { requirements: Requirement[]; departments: NamedRow[]; jobRoles: NamedRow[] }) {
  const dn = new Map(departments.map((d) => [d.id, d.name]));
  const rn = new Map(jobRoles.map((d) => [d.id, d.name]));
  const scope = (r: Requirement) =>
    r.applies_to_all
      ? "Everyone"
      : [...r.department_ids.map((x) => dn.get(x)), ...r.job_role_ids.map((x) => rn.get(x)), ...r.designations].filter(Boolean).join(", ");
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex justify-end"><RequirementDialog requirement={null} departments={departments} jobRoles={jobRoles} /></div>
      <ul className="divide-y rounded-lg border bg-card">
        {requirements.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
            <div className="grid gap-0.5">
              <span className="flex flex-wrap items-center gap-2 font-medium">{r.name} <span className="text-xs text-muted-foreground">{r.code}</span>{!r.is_active && <Pill tone="neutral">Inactive</Pill>}</span>
              <span className="text-xs text-muted-foreground">
                Applies to: {scope(r)} · {r.validity_months ? `renew every ${r.validity_months} months` : "one-off"} · due within {r.due_within_days} days of joining
              </span>
            </div>
            <RequirementDialog requirement={r} departments={departments} jobRoles={jobRoles} />
          </li>
        ))}
        {requirements.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No requirements yet.</li>}
      </ul>
    </div>
  );
}

function RequirementDialog({ requirement, departments, jobRoles }: { requirement: Requirement | null; departments: NamedRow[]; jobRoles: NamedRow[] }) {
  const init = () => ({
    code: requirement?.code ?? "",
    name: requirement?.name ?? "",
    description: requirement?.description ?? "",
    validity_months: requirement?.validity_months ? String(requirement.validity_months) : "",
    due_within_days: String(requirement?.due_within_days ?? 90),
    applies_to_all: requirement?.applies_to_all ?? false,
    department_ids: requirement?.department_ids ?? [],
    job_role_ids: requirement?.job_role_ids ?? [],
    designations: (requirement?.designations ?? []).join(", "),
    is_active: requirement?.is_active ?? true,
  });
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const text = (k: "code" | "name" | "description" | "validity_months" | "due_within_days" | "designations") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    setErrors({});
    setError(null);
    run(
      () =>
        saveRequirement(requirement?.id ?? null, {
          ...v,
          designations: v.designations.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      { onSuccess: () => setOpen(false), onError: (r) => { setErrors(r.fieldErrors ?? {}); setError(r.error); } },
    );
  };

  return (
    <>
      {requirement ? (
        <Button size="sm" variant="ghost" onClick={() => { setV(init()); setOpen(true); }} aria-label={`Edit ${requirement.name}`}><Pencil /> Edit</Button>
      ) : (
        <Button onClick={() => { setV(init()); setOpen(true); }}><Plus /> New requirement</Button>
      )}
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{requirement ? "Edit requirement" : "New mandatory requirement"}</DialogTitle>
            <DialogDescription>Employees who match any of the chosen departments, job roles or designations must complete it.</DialogDescription>
          </DialogHeader>
          <form className="grid max-h-[70vh] gap-3 overflow-y-auto pr-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
              <Field label="Code" required error={errors.code}>{(p) => <Input {...p} value={v.code} onChange={text("code")} maxLength={20} />}</Field>
              <Field label="Name" required error={errors.name}>{(p) => <Input {...p} value={v.name} onChange={text("name")} maxLength={150} />}</Field>
            </div>
            <Field label="Description" error={errors.description}>{(p) => <Textarea {...p} rows={2} value={v.description} onChange={text("description")} maxLength={1000} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Renew every (months)" hint="Leave empty if it never expires" error={errors.validity_months}>{(p) => <Input {...p} type="number" min={1} max={120} value={v.validity_months} onChange={text("validity_months")} />}</Field>
              <Field label="Due within (days of joining)" required error={errors.due_within_days}>{(p) => <Input {...p} type="number" min={1} max={730} value={v.due_within_days} onChange={text("due_within_days")} />}</Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.applies_to_all} onChange={(e) => setV((p) => ({ ...p, applies_to_all: e.target.checked }))} />
              Applies to everyone
            </label>
            {errors.applies_to_all && <p className="text-xs text-[var(--tone-danger)]">{errors.applies_to_all}</p>}
            {!v.applies_to_all && (
              <div className="grid grid-cols-1 gap-3">
                <div className="grid gap-1.5"><span className="text-sm font-medium">Departments</span><CheckboxList name="Departments" options={departments.map((d) => ({ value: d.id, label: d.name }))} value={v.department_ids} onChange={(x) => setV((p) => ({ ...p, department_ids: x }))} /></div>
                <div className="grid gap-1.5"><span className="text-sm font-medium">Job roles</span><CheckboxList name="Job roles" options={jobRoles.map((d) => ({ value: d.id, label: d.name }))} value={v.job_role_ids} onChange={(x) => setV((p) => ({ ...p, job_role_ids: x }))} /></div>
                <Field label="Designations" hint="Separate with commas, for example Staff Nurse, Senior Staff Nurse">{(p) => <Input {...p} value={v.designations} onChange={text("designations")} />}</Field>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.is_active} onChange={(e) => setV((p) => ({ ...p, is_active: e.target.checked }))} />
              Active (counts towards compliance)
            </label>
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save requirement</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
