"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/env";
import type { ActionResult } from "@/lib/types";

const safeNext = (next: unknown) => (typeof next === "string" && /^\/[a-z0-9/_-]*$/i.test(next) ? next : "/dashboard");

export async function signIn(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ email: z.string().trim().email("Enter a valid email address."), password: z.string().min(1, "Enter your password.") })
    .safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { ok: false, error: error.status === 429 ? "Too many attempts. Wait a minute and try again." : "The email or password is incorrect." };
  }
  redirect(safeNext(form.get("next")));
}

export async function demoSignIn(key: string, next?: string): Promise<ActionResult> {
  if (!isDemoMode()) return { ok: false, error: "Demo sign-in is turned off." };
  const account = DEMO_ACCOUNTS.find((a) => a.key === key);
  if (!account) return { ok: false, error: "Unknown demo account." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: account.email, password: process.env.DEMO_PASSWORD! });
  if (error) return { ok: false, error: "The demo account is not available. Run `npm run db:seed` first." };
  redirect(safeNext(next));
}

export async function changePassword(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      password: z
        .string()
        .min(12, "Use at least 12 characters.")
        .max(72, "Use at most 72 characters.")
        .regex(/[a-z]/, "Include a lowercase letter.")
        .regex(/[A-Z]/, "Include an uppercase letter.")
        .regex(/[0-9]/, "Include a number."),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { message: "The passwords do not match.", path: ["confirm"] })
    .safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "Your session has ended. Sign in again." };
  if (DEMO_ACCOUNTS.some((a) => a.email === data.user.email) && isDemoMode()) {
    return { ok: false, error: "Demo accounts share one password, so it cannot be changed here." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: error.message };
  await supabase.rpc("clear_password_flag");
  redirect("/dashboard");
}
