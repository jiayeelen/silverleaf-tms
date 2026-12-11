import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { emailConfig, isDemoMode, isSupabaseAdminConfigured } from "@/lib/env";
import { PageHeader, Section } from "@/components/page-header";
import { Pill } from "@/components/status-badge";
import { RunRemindersButton } from "@/components/run-reminders-button";
import { addDays, todaySG } from "@/lib/format";
import { SettingsForm } from "./form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireViewer("hr");
  const supabase = await createClient();
  const [{ data }, { data: emailCounts }] = await Promise.all([
    supabase.from("settings").select("key, value"),
    supabase.from("notifications").select("email_status").gte("created_at", `${addDays(todaySG(), -30)}T00:00:00+08:00`),
  ]);
  const s = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  const email = emailConfig();
  const counts = { sent: 0, failed: 0, not_configured: 0, pending: 0 } as Record<string, number>;
  for (const n of emailCounts ?? []) counts[n.email_status] = (counts[n.email_status] ?? 0) + 1;
  const cron = Boolean(process.env.CRON_SECRET);

  return (
    <>
      <PageHeader title="Settings" description="Rules and reminder timings used across the system. Changes are recorded in the audit log." />
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <SettingsForm
          initial={{
            organisation_name: String(s.organisation_name ?? ""),
            withdraw_cutoff_days: String(s.withdraw_cutoff_days ?? 7),
            expiry_reminder_days: String(s.expiry_reminder_days ?? 60),
            upcoming_reminder_days: String(s.upcoming_reminder_days ?? 3),
            approval_reminder_days: String(s.approval_reminder_days ?? 2),
          }}
        />
        <div className="grid content-start gap-6">
          <Section title="Email delivery">
            <dl className="grid gap-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt>Status</dt>
                <dd>{email.configured ? <Pill tone="success">Set up</Pill> : <Pill tone="warning">Not set up</Pill>}</dd>
              </div>
              {email.configured && email.testRecipient && (
                <p className="text-xs text-muted-foreground">Test mode: every email goes to one test address instead of the employee.</p>
              )}
              {!email.configured && (
                <p className="text-xs text-muted-foreground">Notifications still appear in the app. Set RESEND_API_KEY and EMAIL_FROM on the server to send emails. Each notification shows its real email outcome.</p>
              )}
              <div className="mt-2 border-t pt-2 text-xs text-muted-foreground">Last 30 days</div>
              <div className="grid grid-cols-2 gap-1 text-xs tabular-nums">
                <span>Sent: {counts.sent}</span>
                <span>Failed: {counts.failed}</span>
                <span>Not sent (not set up): {counts.not_configured}</span>
                <span>Waiting: {counts.pending}</span>
              </div>
            </dl>
          </Section>
          <Section title="Reminders" description="Approval, upcoming training, certificate expiry and mandatory training reminders. Each reminder is sent once.">
            <p className="mb-3 text-xs text-muted-foreground">{cron ? "A daily scheduled job runs them automatically." : "The daily scheduled job is not set up (CRON_SECRET is missing). Use the button to run them."}</p>
            <RunRemindersButton label="Run reminders now" />
          </Section>
          <Section title="System">
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between gap-2"><dt>Demo sign-in buttons</dt><dd>{isDemoMode() ? <Pill tone="warning">On</Pill> : <Pill tone="neutral">Off</Pill>}</dd></div>
              <div className="flex justify-between gap-2"><dt>Create sign-ins and reset passwords</dt><dd>{isSupabaseAdminConfigured() ? <Pill tone="success">Available</Pill> : <Pill tone="warning">Unavailable</Pill>}</dd></div>
            </dl>
            {isDemoMode() && <p className="mt-2 text-xs text-muted-foreground">Turn off DEMO_MODE before real staff use the system.</p>}
          </Section>
        </div>
      </div>
    </>
  );
}
