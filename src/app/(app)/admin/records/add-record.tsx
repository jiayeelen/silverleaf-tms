"use client";
import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect, FormError } from "@/components/form-controls";
import { useAction } from "@/components/use-action";
import { addExternalRecord } from "@/app/actions/records";
import type { NamedRow } from "@/lib/types";

const blank = { employee_id: "", title: "", provider: "", category_id: "", requirement_id: "", start_date: "", end_date: "", actual_hours: "", certificate_issued_on: "", certificate_expires_on: "", remarks: "" };

/** Record training completed outside the system (for example before joining). */
export function AddRecordDialog({ employees, categories, requirements }: { employees: NamedRow[]; categories: NamedRow[]; requirements: NamedRow[] }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    setError(null);
    if (!v.employee_id) return setError("Choose the employee.");
    if (!v.start_date || !v.end_date) return setError("Enter the start and end dates.");
    if (v.actual_hours === "") return setError("Enter the hours attended.");
    run(() => addExternalRecord({ ...v, actual_hours: v.actual_hours }), {
      onSuccess: () => { setOpen(false); setV(blank); },
      onError: (r) => setError(r.error),
    });
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> Add record</Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add a training record</DialogTitle>
            <DialogDescription>For training completed outside this system. It counts towards hours and mandatory compliance.</DialogDescription>
          </DialogHeader>
          <form className="grid grid-cols-1 gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <Field label="Employee" required>
              {(p) => (
                <NativeSelect {...p} value={v.employee_id} onChange={set("employee_id")}>
                  <option value="">Choose an employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </NativeSelect>
              )}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Training title" required>{(p) => <Input {...p} value={v.title} onChange={set("title")} maxLength={200} />}</Field>
              <Field label="Provider">{(p) => <Input {...p} value={v.provider} onChange={set("provider")} maxLength={150} />}</Field>
              <Field label="Category">
                {(p) => (
                  <NativeSelect {...p} value={v.category_id} onChange={set("category_id")}>
                    <option value="">None</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Fulfils mandatory requirement">
                {(p) => (
                  <NativeSelect {...p} value={v.requirement_id} onChange={set("requirement_id")}>
                    <option value="">None</option>
                    {requirements.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Start date" required>{(p) => <Input {...p} type="date" value={v.start_date} onChange={set("start_date")} />}</Field>
              <Field label="End date" required>{(p) => <Input {...p} type="date" value={v.end_date} onChange={set("end_date")} />}</Field>
              <Field label="Hours attended" required>{(p) => <Input {...p} type="number" min={0} step={0.25} value={v.actual_hours} onChange={set("actual_hours")} />}</Field>
              <div />
              <Field label="Certificate issued">{(p) => <Input {...p} type="date" value={v.certificate_issued_on} onChange={set("certificate_issued_on")} />}</Field>
              <Field label="Certificate expires">{(p) => <Input {...p} type="date" value={v.certificate_expires_on} onChange={set("certificate_expires_on")} />}</Field>
            </div>
            <Field label="Remarks">{(p) => <Textarea {...p} rows={2} maxLength={1000} value={v.remarks} onChange={set("remarks")} />}</Field>
            <p className="text-xs text-muted-foreground">You can upload the certificate PDF from the records table after saving.</p>
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Add record</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
