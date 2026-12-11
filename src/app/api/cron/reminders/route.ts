import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPendingEmails } from "@/lib/email";

// Daily job (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>".
// Reminders are idempotent, so running it twice never sends a reminder twice.

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (!authorised(req)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("run_reminders");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const email = await deliverPendingEmails(500);
  return NextResponse.json({ reminders: data, email });
}
