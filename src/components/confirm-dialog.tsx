"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Field, FormError } from "@/components/form-controls";
import { useAction } from "@/components/use-action";
import type { ActionResult } from "@/lib/types";

/**
 * Confirmation for consequential actions. Optionally asks for a reason and/or an amount.
 * Stays open and shows the server's message if the action is refused.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  destructive,
  reason,
  amount,
  extra,
  success,
  onConfirm,
  open: openProp,
  onOpenChange,
}: {
  trigger?: (open: () => void) => React.ReactNode;
  /** Controlled mode, for opening from a menu item. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  reason?: { label: string; required?: boolean; minLength?: number; placeholder?: string };
  amount?: { label: string; max?: number; hint?: string };
  extra?: { label: string; hint?: string; showWhen?: (error: ActionResult<unknown> & { ok: false }) => boolean };
  success?: string;
  onConfirm: (values: { reason: string; amount: number; extra: string }) => Promise<ActionResult<unknown>>;
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = openProp ?? innerOpen;
  const setOpen = (o: boolean) => {
    onOpenChange?.(o);
    if (openProp === undefined) setInnerOpen(o);
  };
  const [reasonText, setReasonText] = useState("");
  const [amountText, setAmountText] = useState("");
  const [extraText, setExtraText] = useState("");
  const [showExtra, setShowExtra] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();

  const reset = () => {
    setReasonText("");
    setAmountText("");
    setExtraText("");
    setShowExtra(false);
    setError(null);
  };

  const submit = () => {
    setError(null);
    const min = reason?.minLength ?? (reason?.required ? 3 : 0);
    if (reason && reasonText.trim().length < min) {
      setError(`${reason.label} must be at least ${min} characters.`);
      return;
    }
    const amt = amountText ? Number(amountText) : 0;
    if (amount && (Number.isNaN(amt) || amt < 0 || (amount.max !== undefined && amt > amount.max))) {
      setError(`${amount.label} must be between 0 and ${amount.max ?? "any amount"}.`);
      return;
    }
    run(() => onConfirm({ reason: reasonText.trim(), amount: amt, extra: extraText.trim() }), {
      success,
      onSuccess: () => {
        setOpen(false);
        reset();
      },
      onError: (r) => {
        setError(r.error);
        if (extra?.showWhen?.(r)) setShowExtra(true);
      },
    });
  };

  return (
    <>
      {trigger?.(() => setOpen(true))}
      <Dialog open={open} onOpenChange={(o) => { if (!pending) { setOpen(o); if (!o) reset(); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {reason && (
              <Field label={reason.label} required={reason.required}>
                {(p) => <Textarea {...p} value={reasonText} onChange={(e) => setReasonText(e.target.value)} placeholder={reason.placeholder} rows={3} maxLength={500} />}
              </Field>
            )}
            {amount && (
              <Field label={amount.label} hint={amount.hint}>
                {(p) => <Input {...p} type="number" inputMode="decimal" min={0} max={amount.max} step="0.01" value={amountText} onChange={(e) => setAmountText(e.target.value)} />}
              </Field>
            )}
            {extra && showExtra && (
              <Field label={extra.label} hint={extra.hint} required>
                {(p) => <Textarea {...p} value={extraText} onChange={(e) => setExtraText(e.target.value)} rows={3} maxLength={500} />}
              </Field>
            )}
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                {confirmLabel}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
