"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import { expenditureSchema, fieldErrors, type ExpenditureInput } from "@/lib/schemas";
import type { ActionResult } from "@/lib/types";

const NOT_HR: ActionResult<never> = { ok: false, error: "Only HR administrators can manage budgets." };
const uuid = z.string().uuid();

const budgetSchema = z.object({
  department_id: uuid,
  fiscal_year: z.number().int().min(2000).max(2100),
  amount: z.coerce.number().min(0, "Cannot be negative.").max(100_000_000).multipleOf(0.01, "Use at most 2 decimal places."),
  notes: z.string().trim().max(300).optional(),
});

export async function setBudget(input: z.input<typeof budgetSchema>): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("budgets").upsert({ ...parsed.data, notes: parsed.data.notes || null }, { onConflict: "department_id,fiscal_year" });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: "Budget saved." };
}

export async function saveExpenditure(id: string | null, input: ExpenditureInput): Promise<ActionResult> {
  const viewer = await viewerFor("hr");
  if (!viewer) return NOT_HR;
  const parsed = expenditureSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("expenditures").update(parsed.data).eq("id", id)
    : await supabase.from("expenditures").insert({ ...parsed.data, created_by: viewer.employee.id });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: id ? "Expenditure saved." : "Expenditure recorded." };
}

export async function deleteExpenditure(id: string): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid record." };
  const supabase = await createClient();
  const { error } = await supabase.from("expenditures").delete().eq("id", id);
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: "Expenditure deleted. The deletion is kept in the audit log." };
}
