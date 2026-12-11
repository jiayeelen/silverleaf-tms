"use client";
import { BellRing, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { runRemindersNow } from "@/app/actions/settings";

/** Creates due reminders now (they also run daily). Duplicate reminders are never sent. */
export function RunRemindersButton({ label = "Send reminders now" }: { label?: string }) {
  const { pending, run } = useAction();
  return (
    <Button variant="outline" disabled={pending} onClick={() => run(runRemindersNow)}>
      {pending ? <Loader2 className="animate-spin" /> : <BellRing />} {label}
    </Button>
  );
}
