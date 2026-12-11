"use client";
import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isStaleDeploymentError } from "@/components/stale-page";

/** Shown instead of a blank page when something fails while a page is showing. */
export function ErrorView({ error, retry }: { error: Error & { digest?: string }; retry?: () => void }) {
  const stale = isStaleDeploymentError(error);
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto grid max-w-md gap-3 py-16 text-center">
      <h1 className="text-xl font-semibold">{stale ? "This page is out of date" : "Something went wrong"}</h1>
      <p className="text-sm text-muted-foreground">
        {stale
          ? "The site was updated while this page was open. Refresh to load the latest version."
          : "The page could not be shown. Refresh to try again. If it keeps happening, sign out and back in."}
      </p>
      {error.digest && <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={() => window.location.reload()}>
          <RotateCw /> Refresh page
        </Button>
        {!stale && retry && (
          <Button variant="outline" onClick={() => retry()}>
            Try again
          </Button>
        )}
        <Button variant="outline" render={<a href="/dashboard" />}>
          Go to dashboard
        </Button>
      </div>
    </div>
  );
}
