"use client";
import { useEffect } from "react";
import { DEPLOYMENT_ID } from "@/lib/deployment";
import { promptRefresh } from "@/components/stale-page";

const EVERY_MS = 5 * 60 * 1000;

/** Checks for a newer deployment when the tab regains focus and every few minutes, and offers a refresh. */
export function UpdateWatcher() {
  useEffect(() => {
    if (DEPLOYMENT_ID === "local") return;
    let done = false;
    let last = 0;
    const check = async () => {
      if (done || document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      last = Date.now();
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        if (!r.ok) return;
        const { id } = (await r.json()) as { id?: string };
        if (id && id !== DEPLOYMENT_ID) {
          done = true;
          promptRefresh("update");
        }
      } catch {
        // offline or signed out: try again later
      }
    };
    const timer = window.setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return null;
}
