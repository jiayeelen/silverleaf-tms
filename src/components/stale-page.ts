"use client";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { toast } from "sonner";

const TOAST_ID = "new-version";

/** True when a server action failed because the page came from an older (or newer) deployment. */
export function isStaleDeploymentError(e: unknown) {
  if (unstable_isUnrecognizedActionError(e)) return true;
  // fallback for older messages
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /server action ".*" was not found|older or newer deployment|failed to find server action/i.test(msg);
}

/** One persistent message with a Refresh button. Reloading is left to the user so nothing typed is lost. */
export function promptRefresh(reason: "stale" | "update") {
  toast.info(reason === "stale" ? "This page is out of date, so that change was not saved." : "A new version of the site is available.", {
    id: TOAST_ID,
    description: reason === "stale" ? "Refresh the page, then try again." : "Refresh to get the latest version.",
    duration: Infinity,
    action: { label: "Refresh", onClick: () => window.location.reload() },
  });
}
