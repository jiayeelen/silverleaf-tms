"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import { deliverPendingEmails } from "@/lib/email";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  organisation_name: z.string().trim().min(2, "Enter the organisation name.").max(120),
  withdraw_cutoff_days: z.coerce.number().int().min(0, "0 or more.").max(90),
  expiry_reminder_days: z.coerce.number().int().min(1).max(365),
  upcoming_reminder_days: z.coerce.number().int().min(1).max(30),
  approval_reminder_days: z.coerce.number().int().min(1).max(30),
});

export async function saveSettings(input: z.input<typeof schema>): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return { ok: false, error: "Only HR administrators can change settings." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  for (const [key, value] of Object.entries(parsed.data)) {
    const { error } = await supabase.from("settings").update({ value }).eq("key", key);
    if (error) return fail(error);
  }
  afterMutation();
  return { ok: true, message: "Settings saved." };
}

export async function runRemindersNow(): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return { ok: false, error: "Only HR administrators can run reminders." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_reminders");
  if (error) return fail(error);
  const created = (data as { created: number }).created;
  const email = await deliverPendingEmails(200);
  afterMutation();
  return {
    ok: true,
    message: `${created} new ${created === 1 ? "reminder" : "reminders"} created.${email.processed ? ` Email: ${"sent" in email && email.sent ? `${email.sent} sent` : "not sent (email is not set up)"}.` : ""}`,
  };
}
