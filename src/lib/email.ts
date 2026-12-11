import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfig, siteUrl } from "@/lib/env";

/**
 * Sends emails for notifications that are waiting. Each notification records the real outcome:
 * sent (with time), failed (with the provider's error) or not_configured. Nothing is marked as
 * sent unless the provider accepted it.
 */
export async function deliverPendingEmails(limit = 50) {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { processed: 0, skipped: "no service role key" };
  }
  const { data: rows, error } = await admin
    .from("notifications")
    .select("id, title, body, link, recipient:employees!notifications_recipient_id_fkey(email, full_name)")
    .eq("email_status", "pending")
    .order("created_at")
    .limit(limit);
  if (error || !rows?.length) return { processed: 0 };

  const cfg = emailConfig();
  if (!cfg.configured) {
    await admin
      .from("notifications")
      .update({ email_status: "not_configured", email_error: "RESEND_API_KEY or EMAIL_FROM is not set" })
      .in("id", rows.map((r) => r.id))
      .eq("email_status", "pending");
    return { processed: rows.length, sent: 0 };
  }

  let sent = 0;
  for (const n of rows) {
    const recipient = Array.isArray(n.recipient) ? n.recipient[0] : n.recipient;
    const to = cfg.testRecipient ?? recipient?.email;
    if (!to) {
      await admin.from("notifications").update({ email_status: "failed", email_error: "No email address" }).eq("id", n.id);
      continue;
    }
    const link = n.link ? `${siteUrl}${n.link}` : siteUrl;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `notification-${n.id}`,
        },
        body: JSON.stringify({
          from: cfg.from,
          to: [to],
          subject: n.title,
          text: `Hello ${recipient?.full_name ?? ""},\n\n${n.body}\n\nOpen the Training Management System: ${link}\n`,
        }),
      });
      if (res.ok) {
        sent++;
        await admin.from("notifications").update({
          email_status: "sent",
          emailed_at: new Date().toISOString(),
          email_error: cfg.testRecipient ? `Sent to the test inbox (${cfg.testRecipient}), not the employee's address` : null,
        }).eq("id", n.id);
      } else {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        await admin.from("notifications").update({
          email_status: "failed",
          email_error: `Email provider refused it (${res.status}): ${body.message ?? res.statusText}`.slice(0, 500),
        }).eq("id", n.id);
      }
    } catch (e) {
      await admin.from("notifications").update({
        email_status: "failed",
        email_error: `Could not reach the email provider: ${(e as Error).message}`.slice(0, 500),
      }).eq("id", n.id);
    }
  }
  return { processed: rows.length, sent };
}
