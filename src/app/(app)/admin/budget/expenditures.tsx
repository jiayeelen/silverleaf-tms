"use client";
import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { DataTable, type Column } from "@/components/data-table";
import { Section } from "@/components/page-header";
import { PaymentBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect, FormError } from "@/components/form-controls";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAction } from "@/components/use-action";
import { deleteExpenditure, saveExpenditure } from "@/app/actions/budget";
import { EXPENDITURE_KIND, PAYMENT } from "@/lib/labels";
import { fmtDate, fmtMoney } from "@/lib/format";
import type { Expenditure, NamedRow } from "@/lib/types";

export function ExpenditureTable({ year, rows, departments, courses }: { year: number; rows: Expenditure[]; departments: NamedRow[]; courses: NamedRow[] }) {
  const dn = new Map(departments.map((d) => [d.id, d.name]));
  const columns: Column<Expenditure>[] = [
    { key: "desc", header: "Description", sort: (r) => r.description, cell: (r) => <div className="grid"><span className="font-medium">{r.description}</span><span className="text-xs text-muted-foreground">{EXPENDITURE_KIND[r.kind]} · {dn.get(r.department_id)}</span></div> },
    { key: "invoice", header: "Invoice", hideBelow: "md", sort: (r) => r.invoice_date, cell: (r) => (r.invoice_no ? <div className="grid"><span>{r.invoice_no}</span><span className="text-xs text-muted-foreground">{fmtDate(r.invoice_date)}</span></div> : <span className="text-xs text-muted-foreground">Not invoiced</span>) },
    { key: "amount", header: "Amount", align: "right", sort: (r) => Number(r.amount), cell: (r) => <div className="grid justify-items-end tabular-nums"><span>{fmtMoney(r.amount)}</span>{Number(r.grant_amount) > 0 && <span className="text-xs text-muted-foreground">−{fmtMoney(r.grant_amount)} grant</span>}</div> },
    { key: "pay", header: "Payment", hideBelow: "sm", sort: (r) => r.payment_status, cell: (r) => <div className="grid gap-0.5"><PaymentBadge value={r.payment_status} />{r.paid_on && <span className="text-xs text-muted-foreground">{fmtDate(r.paid_on)}</span>}</div> },
    {
      key: "actions",
      header: "",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <ExpenditureDialog year={year} row={r} departments={departments} courses={courses} />
          <ConfirmDialog
            destructive
            title="Delete this expenditure?"
            description={`${r.description}, ${fmtMoney(r.amount)}. The deletion is kept in the audit log.`}
            confirmLabel="Delete"
            onConfirm={() => deleteExpenditure(r.id)}
            trigger={(open) => <Button size="icon-sm" variant="ghost" aria-label={`Delete ${r.description}`} onClick={open}><Trash2 /></Button>}
          />
        </div>
      ),
    },
  ];
  return (
    <Section title={`Expenditure ${year}`} actions={<ExpenditureDialog year={year} row={null} departments={departments} courses={courses} />}>
      <DataTable
        caption={`Expenditure for ${year}`}
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        search={(r) => `${r.description} ${r.invoice_no ?? ""} ${r.funding_source ?? ""} ${dn.get(r.department_id)}`}
        searchPlaceholder="Search description, invoice or grant"
        filters={[
          { key: "dept", label: "Department", options: departments.map((d) => ({ value: d.id, label: d.name })), match: (r, v) => r.department_id === v },
          { key: "pay", label: "Payment", options: Object.entries(PAYMENT).map(([value, p]) => ({ value, label: p.label })), match: (r, v) => r.payment_status === v },
          { key: "kind", label: "Type", options: Object.entries(EXPENDITURE_KIND).map(([value, label]) => ({ value, label })), match: (r, v) => r.kind === v },
        ]}
        initialSort={{ key: "invoice", dir: "desc" }}
        empty={{ title: "No expenditure recorded for this year" }}
      />
    </Section>
  );
}

function ExpenditureDialog({ year, row, departments, courses }: { year: number; row: Expenditure | null; departments: NamedRow[]; courses: NamedRow[] }) {
  const init = () => ({
    department_id: row?.department_id ?? "",
    fiscal_year: row?.fiscal_year ?? year,
    kind: row?.kind ?? ("course_fee" as const),
    course_id: row?.course_id ?? "",
    description: row?.description ?? "",
    amount: row ? String(row.amount) : "",
    grant_amount: row ? String(row.grant_amount) : "0",
    funding_source: row?.funding_source ?? "",
    invoice_no: row?.invoice_no ?? "",
    invoice_date: row?.invoice_date ?? "",
    payment_status: row?.payment_status ?? ("unpaid" as const),
    paid_on: row?.paid_on ?? "",
  });
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const set = (k: keyof ReturnType<typeof init>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const submit = () => {
    setErrors({});
    setError(null);
    run(() => saveExpenditure(row?.id ?? null, v), { onSuccess: () => setOpen(false), onError: (r) => { setErrors(r.fieldErrors ?? {}); setError(r.error); } });
  };
  return (
    <>
      {row ? (
        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${row.description}`} onClick={() => { setV(init()); setOpen(true); }}><Pencil /></Button>
      ) : (
        <Button size="sm" onClick={() => { setV(init()); setOpen(true); }}><Plus /> Record expenditure</Button>
      )}
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{row ? "Edit expenditure" : "Record expenditure"}</DialogTitle>
            <DialogDescription>An invoice number can only be used once, and each application&apos;s course fee can only be recorded once.</DialogDescription>
          </DialogHeader>
          <form className="grid max-h-[70vh] gap-3 overflow-y-auto pr-1" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Department" required error={errors.department_id}>
                {(p) => (
                  <NativeSelect {...p} value={v.department_id} onChange={set("department_id")}>
                    <option value="">Choose a department</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Type" required error={errors.kind}>
                {(p) => (
                  <NativeSelect {...p} value={v.kind} onChange={set("kind")}>
                    {Object.entries(EXPENDITURE_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field className="sm:col-span-2" label="Course" error={errors.course_id}>
                {(p) => (
                  <NativeSelect {...p} value={v.course_id} onChange={set("course_id")}>
                    <option value="">Not linked to a course</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field className="sm:col-span-2" label="Description" required error={errors.description}>{(p) => <Input {...p} value={v.description} onChange={set("description")} maxLength={300} />}</Field>
              <Field label="Amount (SGD)" required error={errors.amount}>{(p) => <Input {...p} type="number" min={0} step="0.01" value={v.amount} onChange={set("amount")} />}</Field>
              <Field label="Grant or subsidy (SGD)" error={errors.grant_amount}>{(p) => <Input {...p} type="number" min={0} step="0.01" value={v.grant_amount} onChange={set("grant_amount")} />}</Field>
              <Field className="sm:col-span-2" label="Funding source" hint="Required when there is a grant" error={errors.funding_source}>{(p) => <Input {...p} value={v.funding_source} onChange={set("funding_source")} maxLength={150} />}</Field>
              <Field label="Invoice number" error={errors.invoice_no}>{(p) => <Input {...p} value={v.invoice_no} onChange={set("invoice_no")} maxLength={40} />}</Field>
              <Field label="Invoice date" error={errors.invoice_date}>{(p) => <Input {...p} type="date" value={v.invoice_date} onChange={set("invoice_date")} />}</Field>
              <Field label="Payment status" required error={errors.payment_status}>
                {(p) => (
                  <NativeSelect {...p} value={v.payment_status} onChange={set("payment_status")}>
                    {Object.entries(PAYMENT).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Paid on" error={errors.paid_on}>{(p) => <Input {...p} type="date" value={v.paid_on} onChange={set("paid_on")} />}</Field>
            </div>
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
