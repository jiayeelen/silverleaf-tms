"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/page-header";
import { Field, FormError } from "@/components/form-controls";
import { useAction } from "@/components/use-action";
import { saveSettings } from "@/app/actions/settings";

type Values = { organisation_name: string; withdraw_cutoff_days: string; expiry_reminder_days: string; upcoming_reminder_days: string; approval_reminder_days: string };

export function SettingsForm({ initial }: { initial: Values }) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const changed = JSON.stringify(v) !== JSON.stringify(initial);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        run(() => saveSettings(v), { onError: (r) => setError(r.error) });
      }}
    >
      <Section title="General">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="sm:col-span-2" label="Organisation name" required>{(p) => <Input {...p} value={v.organisation_name} onChange={set("organisation_name")} maxLength={120} />}</Field>
          <Field label="Withdrawal cut-off (days before start)" required hint="After this, only HR can withdraw an approved place">
            {(p) => <Input {...p} type="number" min={0} max={90} value={v.withdraw_cutoff_days} onChange={set("withdraw_cutoff_days")} />}
          </Field>
          <Field label="Certificate expiry warning (days)" required hint="Reminder this many days before a certificate expires">
            {(p) => <Input {...p} type="number" min={1} max={365} value={v.expiry_reminder_days} onChange={set("expiry_reminder_days")} />}
          </Field>
          <Field label="Upcoming training reminder (days)" required hint="Reminder this many days before training starts">
            {(p) => <Input {...p} type="number" min={1} max={30} value={v.upcoming_reminder_days} onChange={set("upcoming_reminder_days")} />}
          </Field>
          <Field label="Approval reminder (days waiting)" required hint="Remind approvers after an application waits this long">
            {(p) => <Input {...p} type="number" min={1} max={30} value={v.approval_reminder_days} onChange={set("approval_reminder_days")} />}
          </Field>
        </div>
        <div className="mt-4 grid gap-3">
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={!changed || pending} onClick={() => setV(initial)}>Undo changes</Button>
            <Button type="submit" disabled={!changed || pending}>{pending && <Loader2 className="animate-spin" />} Save settings</Button>
          </div>
        </div>
      </Section>
    </form>
  );
}
