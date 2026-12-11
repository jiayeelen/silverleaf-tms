"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";

export async function markNotificationsRead(ids: string[] | null): Promise<ActionResult> {
  const parsed = z.array(z.string().uuid()).max(500).nullable().safeParse(ids);
  if (!parsed.success) return { ok: false, error: "Invalid selection." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_notifications_read", { p_ids: parsed.data });
  if (error) return fail(error);
  revalidatePath("/", "layout");
  return { ok: true, message: data ? `Marked ${data} as read.` : "Nothing new to mark." };
}
