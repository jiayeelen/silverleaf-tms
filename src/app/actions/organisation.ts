"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import { fieldErrors, requirementSchema, type RequirementInput } from "@/lib/schemas";
import type { ActionResult } from "@/lib/types";

const NOT_HR: ActionResult<never> = { ok: false, error: "Only HR administrators can change this." };
const uuid = z.string().uuid();

const deptSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,10}$/, "2–10 capital letters."),
  name: z.string().trim().min(2, "At least 2 characters.").max(100),
  hod_id: z.union([uuid, z.literal(""), z.null()]).transform((v) => v || null),
});

export async function saveDepartment(id: string | null, input: z.input<typeof deptSchema>): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = deptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("departments").update(parsed.data).eq("id", id) : await supabase.from("departments").insert(parsed.data);
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: id ? "Department saved." : "Department added." };
}

const TABLES = { job_roles: "Job role", training_categories: "Category", departments: "Department" } as const;
type Lookup = keyof typeof TABLES;

export async function saveLookup(table: "job_roles" | "training_categories", id: string | null, name: string): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const n = name.trim();
  if (n.length < 2 || n.length > 100) return { ok: false, error: "Use 2–100 characters." };
  const supabase = await createClient();
  const { error } = id ? await supabase.from(table).update({ name: n }).eq("id", id) : await supabase.from(table).insert({ name: n });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: `${TABLES[table]} saved.` };
}

export async function deleteLookup(table: Lookup, id: string): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid item." };
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: `${TABLES[table]} deleted.` };
}

export async function saveRequirement(id: string | null, input: RequirementInput): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = requirementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("mandatory_requirements").update(parsed.data).eq("id", id)
    : await supabase.from("mandatory_requirements").insert(parsed.data);
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: "Requirement saved. Compliance figures are updated." };
}
