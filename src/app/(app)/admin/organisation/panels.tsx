"use client";
import { useState } from "react";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Section } from "@/components/page-header";
import { Field, NativeSelect, FormError } from "@/components/form-controls";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAction } from "@/components/use-action";
import { deleteLookup, saveDepartment, saveLookup } from "@/app/actions/organisation";
import type { NamedRow } from "@/lib/types";

type Dept = { id: string; code: string; name: string; hod_id: string | null; headcount: number };
type Person = { id: string; full_name: string; designation: string; department_id: string };

export function DepartmentsPanel({ departments, people }: { departments: Dept[]; people: Person[] }) {
  const name = new Map(people.map((p) => [p.id, p.full_name]));
  return (
    <Section title="Departments" actions={<DepartmentDialog dept={null} people={people} />}>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Departments</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="py-2 pr-3 font-medium">Department</th>
              <th scope="col" className="py-2 pr-3 font-medium">Head of department</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Active staff</th>
              <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {departments.map((d) => (
              <tr key={d.id}>
                <td className="py-2 pr-3"><span className="font-medium">{d.name}</span> <span className="text-xs text-muted-foreground">{d.code}</span></td>
                <td className="py-2 pr-3">{d.hod_id ? name.get(d.hod_id) ?? "Inactive employee" : <span className="text-[var(--tone-warning)]">Not set: approvals go to HR</span>}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{d.headcount}</td>
                <td className="py-2 text-right">
                  <div className="flex justify-end gap-1">
                    <DepartmentDialog dept={d} people={people} />
                    <ConfirmDialog
                      destructive
                      title={`Delete ${d.name}?`}
                      description="Only possible when no employees, courses or budgets refer to it."
                      confirmLabel="Delete"
                      onConfirm={() => deleteLookup("departments", d.id)}
                      trigger={(open) => <Button size="icon-sm" variant="ghost" aria-label={`Delete ${d.name}`} disabled={d.headcount > 0} onClick={open}><Trash2 /></Button>}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function DepartmentDialog({ dept, people }: { dept: Dept | null; people: Person[] }) {
  const init = () => ({ code: dept?.code ?? "", name: dept?.name ?? "", hod_id: dept?.hod_id ?? "" });
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const members = dept ? people.filter((p) => p.department_id === dept.id) : [];
  const submit = () => {
    setErrors({});
    setError(null);
    run(() => saveDepartment(dept?.id ?? null, v), { onSuccess: () => setOpen(false), onError: (r) => { setErrors(r.fieldErrors ?? {}); setError(r.error); } });
  };
  return (
    <>
      {dept ? (
        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${dept.name}`} onClick={() => { setV(init()); setOpen(true); }}><Pencil /></Button>
      ) : (
        <Button size="sm" onClick={() => { setV(init()); setOpen(true); }}><Plus /> Add department</Button>
      )}
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dept ? `Edit ${dept.name}` : "Add department"}</DialogTitle>
            <DialogDescription>The head of department must be an active member of the department.</DialogDescription>
          </DialogHeader>
          <form className="grid grid-cols-1 gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
              <Field label="Code" required error={errors.code}>{(p) => <Input {...p} value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} maxLength={10} />}</Field>
              <Field label="Name" required error={errors.name}>{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={100} />}</Field>
            </div>
            {dept && (
              <Field label="Head of department" error={errors.hod_id}>
                {(p) => (
                  <NativeSelect {...p} value={v.hod_id} onChange={(e) => setV({ ...v, hod_id: e.target.value })}>
                    <option value="">None (HR approves instead)</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.full_name} ({m.designation})</option>)}
                  </NativeSelect>
                )}
              </Field>
            )}
            {!dept && <p className="text-xs text-muted-foreground">Add staff to the department first, then choose its head.</p>}
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function LookupPanel({ table, title, items }: { table: "job_roles" | "training_categories"; title: string; items: NamedRow[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [adding, setAdding] = useState("");
  const { pending, run } = useAction();
  const singular = table === "job_roles" ? "job role" : "category";
  return (
    <Section title={title}>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveLookup(table, null, adding), { onSuccess: () => setAdding("") });
        }}
      >
        <label className="sr-only" htmlFor={`add-${table}`}>New {singular}</label>
        <Input id={`add-${table}`} placeholder={`New ${singular}`} value={adding} onChange={(e) => setAdding(e.target.value)} maxLength={100} />
        <Button type="submit" variant="outline" disabled={pending || adding.trim().length < 2}><Plus /> Add</Button>
      </form>
      <ul className="divide-y">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 py-1.5">
            {editing === i.id ? (
              <form
                className="flex flex-1 gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => saveLookup(table, i.id, text), { onSuccess: () => setEditing(null) });
                }}
              >
                <Input aria-label={`Rename ${i.name}`} autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={100} className="h-7" />
                <Button type="submit" size="icon-sm" disabled={pending} aria-label="Save">{pending ? <Loader2 className="animate-spin" /> : <Check />}</Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Cancel" onClick={() => setEditing(null)}><X /></Button>
              </form>
            ) : (
              <>
                <span className="text-sm">{i.name}</span>
                <span className="flex gap-1">
                  <Button size="icon-sm" variant="ghost" aria-label={`Rename ${i.name}`} onClick={() => { setEditing(i.id); setText(i.name); }}><Pencil /></Button>
                  <ConfirmDialog
                    destructive
                    title={`Delete ${i.name}?`}
                    description={`Only possible when nothing uses this ${singular}.`}
                    confirmLabel="Delete"
                    onConfirm={() => deleteLookup(table, i.id)}
                    trigger={(open) => <Button size="icon-sm" variant="ghost" aria-label={`Delete ${i.name}`} onClick={open}><Trash2 /></Button>}
                  />
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
