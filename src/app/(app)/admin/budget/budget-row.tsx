"use client";
import { useState } from "react";
import { Check, Loader2, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "@/components/use-action";
import { setBudget } from "@/app/actions/budget";
import { fmtMoney } from "@/lib/format";
import type { BudgetSummary } from "@/lib/types";

export function BudgetRow({ row, year, notes }: { row: BudgetSummary; year: number; notes: string | null }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(row.budget));
  const { pending, run } = useAction();
  const save = () => run(() => setBudget({ department_id: row.department_id, fiscal_year: year, amount, notes: notes ?? undefined }), { onSuccess: () => setEditing(false) });
  const over = Number(row.remaining) < 0;
  return (
    <tr>
      <td className="py-2 pr-3 font-sans">{row.department_name}</td>
      <td className="py-2 pr-3 text-right">
        {editing ? (
          <form className="flex justify-end gap-1" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <Input aria-label={`Budget for ${row.department_name}`} autoFocus className="h-7 w-32 text-right" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button type="submit" size="icon-sm" disabled={pending} aria-label="Save budget">{pending ? <Loader2 className="animate-spin" /> : <Check />}</Button>
            <Button type="button" size="icon-sm" variant="ghost" disabled={pending} aria-label="Cancel" onClick={() => { setAmount(String(row.budget)); setEditing(false); }}><X /></Button>
          </form>
        ) : (
          fmtMoney(row.budget)
        )}
      </td>
      <td className="hidden py-2 pr-3 text-right md:table-cell">{fmtMoney(row.approved_cost)}</td>
      <td className="py-2 pr-3 text-right">{fmtMoney(row.actual_spend)}</td>
      <td className="hidden py-2 pr-3 text-right lg:table-cell">{fmtMoney(row.committed_uninvoiced)}</td>
      <td className={`py-2 pr-3 text-right font-medium ${over ? "text-[var(--tone-danger)]" : ""}`}>{fmtMoney(row.remaining)}{over && <span className="sr-only"> (over budget)</span>}</td>
      <td className="py-2 text-right">
        {!editing && <Button size="icon-sm" variant="ghost" aria-label={`Edit budget for ${row.department_name}`} onClick={() => setEditing(true)}><Pencil /></Button>}
      </td>
    </tr>
  );
}
