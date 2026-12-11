"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/types";
import { isStaleDeploymentError, promptRefresh } from "@/components/stale-page";

/** Runs a server action with a pending state, toasts the outcome and refreshes the page data. */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function run<T>(
    fn: () => Promise<ActionResult<T>>,
    opts: { success?: string; onSuccess?: (r: ActionResult<T> & { ok: true }) => void; onError?: (r: ActionResult<T> & { ok: false }) => void } = {},
  ) {
    startTransition(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          toast.success(r.message ?? opts.success ?? "Saved");
          opts.onSuccess?.(r);
          router.refresh();
        } else {
          if (!opts.onError) toast.error(r.error);
          opts.onError?.(r);
        }
      } catch (e) {
        if (isStaleDeploymentError(e)) promptRefresh("stale");
        else toast.error("Something went wrong. Check your connection and try again.");
      }
    });
  }
  return { pending, run };
}
