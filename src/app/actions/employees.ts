"use server";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import { employeeSchema, fieldErrors, type EmployeeInput } from "@/lib/schemas";
import { DEMO_ACCOUNTS, isSupabaseAdminConfigured } from "@/lib/env";
import type { ActionResult } from "@/lib/types";

const NOT_HR: ActionResult<never> = { ok: false, error: "Only HR administrators can manage employees." };
const id = z.string().uuid();

/** 16 characters with upper, lower and digits; no look-alike characters. Shown to HR once. */
function tempPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789"];
  const all = sets.join("");
  const chars = sets.map((s) => s[randomInt(s.length)]);
  while (chars.length < 16) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export async function saveEmployee(
  employeeId: string | null,
  input: EmployeeInput,
  createLogin: boolean,
): Promise<ActionResult<{ id: string; tempPassword?: string }>> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();

  if (employeeId) {
    if (!id.safeParse(employeeId).success) return { ok: false, error: "Invalid employee." };
    const { data: before } = await supabase.from("employees").select("user_id, email").eq("id", employeeId).single();
    const { error } = await supabase.from("employees").update(v).eq("id", employeeId);
    if (error) return fail(error);
    if (before?.user_id && before.email !== v.email) {
      if (!isSupabaseAdminConfigured()) return { ok: false, error: "Saved, but the sign-in email was not changed: the service role key is not configured." };
      const { error: authErr } = await createAdminClient().auth.admin.updateUserById(before.user_id, { email: v.email, email_confirm: true });
      if (authErr) return { ok: false, error: `Saved, but the sign-in email could not be changed: ${authErr.message}` };
    }
    afterMutation();
    return { ok: true, data: { id: employeeId }, message: "Employee saved." };
  }

  let userId: string | null = null;
  let password: string | undefined;
  if (createLogin && !isSupabaseAdminConfigured()) return { ok: false, error: "Sign-ins cannot be created: the service role key is not configured." };
  const admin = createLogin ? createAdminClient() : null;
  if (admin) {
    password = tempPassword();
    const { data, error } = await admin.auth.admin.createUser({ email: v.email, password, email_confirm: true });
    if (error) return { ok: false, error: /already/i.test(error.message) ? "A sign-in with this email already exists." : error.message };
    userId = data.user.id;
  }
  const { data, error } = await supabase
    .from("employees")
    .insert({ ...v, user_id: userId, must_change_password: Boolean(userId) })
    .select("id")
    .single();
  if (error) {
    if (admin && userId) await admin.auth.admin.deleteUser(userId);
    return fail(error);
  }
  afterMutation();
  return { ok: true, data: { id: data.id, tempPassword: password }, message: "Employee added." };
}

async function loadLinked(employeeId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("employees").select("id, user_id, email, full_name").eq("id", employeeId).maybeSingle();
  return data;
}

export async function createLogin(employeeId: string): Promise<ActionResult<{ tempPassword: string }>> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!id.safeParse(employeeId).success) return { ok: false, error: "Invalid employee." };
  if (!isSupabaseAdminConfigured()) return { ok: false, error: "The service role key is not configured on the server." };
  const emp = await loadLinked(employeeId);
  if (!emp) return { ok: false, error: "Employee not found." };
  if (emp.user_id) return { ok: false, error: "This employee already has a sign-in." };
  const admin = createAdminClient();
  const password = tempPassword();
  const { data, error } = await admin.auth.admin.createUser({ email: emp.email, password, email_confirm: true });
  if (error) return { ok: false, error: /already/i.test(error.message) ? "A sign-in with this email already exists." : error.message };
  const supabase = await createClient();
  const { error: linkErr } = await supabase.from("employees").update({ user_id: data.user.id, must_change_password: true }).eq("id", employeeId);
  if (linkErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return fail(linkErr);
  }
  afterMutation();
  return { ok: true, data: { tempPassword: password }, message: "Sign-in created." };
}

export async function resetPassword(employeeId: string): Promise<ActionResult<{ tempPassword: string }>> {
  const viewer = await viewerFor("hr");
  if (!viewer) return NOT_HR;
  if (!id.safeParse(employeeId).success) return { ok: false, error: "Invalid employee." };
  if (!isSupabaseAdminConfigured()) return { ok: false, error: "The service role key is not configured on the server." };
  const emp = await loadLinked(employeeId);
  if (!emp?.user_id) return { ok: false, error: "This employee has no sign-in yet." };
  if (DEMO_ACCOUNTS.some((a) => a.email === emp.email)) return { ok: false, error: "Demo account passwords are managed by the seed script." };
  if (emp.user_id === viewer.userId) return { ok: false, error: "Use Change password in your account menu for your own password." };
  const password = tempPassword();
  const { error } = await createAdminClient().auth.admin.updateUserById(emp.user_id, { password });
  if (error) return { ok: false, error: error.message };
  const supabase = await createClient();
  await supabase.from("employees").update({ must_change_password: true }).eq("id", employeeId);
  afterMutation();
  return { ok: true, data: { tempPassword: password }, message: "Temporary password set." };
}

export async function setEmployeeActive(employeeId: string, active: boolean): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!id.safeParse(employeeId).success) return { ok: false, error: "Invalid employee." };
  const supabase = await createClient();
  const { data: emp, error } = await supabase.from("employees").update({ is_active: active }).eq("id", employeeId).select("user_id").single();
  if (error) return fail(error);
  if (emp.user_id && isSupabaseAdminConfigured()) {
    // The database already refuses inactive employees; also block or restore sign-in as well, so a deactivated person cannot keep using an old session
    await createAdminClient().auth.admin.updateUserById(emp.user_id, { ban_duration: active ? "none" : "876000h" });
  }
  afterMutation();
  return { ok: true, message: active ? "Employee reactivated." : "Employee deactivated and signed out of the system." };
}
