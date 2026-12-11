"use client";
import { useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect, FormError } from "@/components/form-controls";
import { useAction } from "@/components/use-action";
import { correctRecord } from "@/app/actions/records";
import type { Attendance, TrainingRecord } from "@/lib/types";

export function CorrectRecordDialog({ record, who }: { record: TrainingRecord; who: string }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const [error, setError] = useState<string | null>(null);
  const initial = () => ({
    attendance: record.attendance,
    actual_hours: String(record.actual_hours),
    certificate_issued_on: record.certificate_issued_on ?? "",
    certificate_expires_on: record.certificate_expires_on ?? "",
    remarks: record.remarks ?? "",
    reason: "",
  });
  const [v, setV] = useState(initial);
  const set = (k: keyof ReturnType<typeof initial>) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    setError(null);
    run(() => correctRecord({ recordId: record.id, ...v, attendance: v.attendance as Attendance }), {
      onSuccess: () => setOpen(false),
      onError: (r) => setError(r.error),
    });
  };

  return (
    <>
      <Button size="icon-sm" variant="ghost" aria-label={`Correct record for ${who}`} onClick={() => { setV(initial()); setError(null); setOpen(true); }}>
        <Pencil />
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Correct training record</DialogTitle>
            <DialogDescription>{who} · {record.title}. The old and new values and your reason are saved in the audit log.</DialogDescription>
          </DialogHeader>
          <form className="grid grid-cols-1 gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Attendance" required>
                {(p) => (
                  <NativeSelect {...p} value={v.attendance} onChange={set("attendance")}>
                    <option value="attended">Attended</option>
                    <option value="incomplete">Incomplete</option>
                    <option value="absent">Absent</option>
                  </NativeSelect>
                )}
              </Field>
              <Field label="Actual hours" required>
                {(p) => <Input {...p} type="number" min={0} step={0.25} value={v.actual_hours} onChange={set("actual_hours")} />}
              </Field>
              <Field label="Certificate issued">
                {(p) => <Input {...p} type="date" value={v.certificate_issued_on} onChange={set("certificate_issued_on")} />}
              </Field>
              <Field label="Certificate expires">
                {(p) => <Input {...p} type="date" value={v.certificate_expires_on} onChange={set("certificate_expires_on")} />}
              </Field>
            </div>
            <Field label="Remarks">
              {(p) => <Textarea {...p} rows={2} maxLength={1000} value={v.remarks} onChange={set("remarks")} />}
            </Field>
            <Field label="Reason for the correction" required hint="At least 5 characters">
              {(p) => <Textarea {...p} rows={2} maxLength={500} value={v.reason} onChange={set("reason")} />}
            </Field>
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save correction</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
