"use client";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/form-controls";
import { changePassword } from "@/app/actions/auth";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="mt-6 grid gap-4">
      <Field label="New password">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={12} required />}</Field>
      <Field label="Repeat new password">{(p) => <Input {...p} name="confirm" type="password" autoComplete="new-password" required />}</Field>
      <FormError message={state && !state.ok ? state.error : null} />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save password
      </Button>
    </form>
  );
}
