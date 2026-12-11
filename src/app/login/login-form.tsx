"use client";
import { useActionState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/form-controls";
import { demoSignIn, signIn } from "@/app/actions/auth";
import { isStaleDeploymentError, promptRefresh } from "@/components/stale-page";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="mt-6 grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required />}</Field>
      <Field label="Password">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>
      <FormError message={state && !state.ok ? state.error : null} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Sign in
      </Button>
      <p className="text-xs text-muted-foreground">Forgotten your password? Ask HR to reset it.</p>
    </form>
  );
}

export function DemoButtons({ accounts, next }: { accounts: { key: string; label: string; who: string }[]; next?: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 grid gap-2">
      {accounts.map((a) => (
        <Button
          key={a.key}
          variant="outline"
          className="h-auto justify-start py-2 text-left"
          disabled={pending}
          onClick={() =>
            start(async () => {
              try {
                const r = await demoSignIn(a.key, next);
                if (r && !r.ok) toast.error(r.error);
              } catch (e) {
                // Success redirects by throwing a navigation signal: let Next.js handle anything that is not a stale page.
                if (isStaleDeploymentError(e)) promptRefresh("stale");
                else throw e;
              }
            })
          }
        >
          <span className="grid">
            <span className="font-medium">{a.label}</span>
            <span className="text-xs font-normal text-muted-foreground">{a.who}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}
