import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AppStatus } from "@/lib/types";

type StepState = "done" | "current" | "todo" | "failed" | "skipped";

/**
 * The approval pipeline: Submitted → RO → HOD → Confirmed.
 * Shows exactly where an application is, and where it stopped if it was rejected.
 */
export function ApprovalSteps({
  status,
  rejectedAt,
  hasRo = true,
  compact = false,
}: {
  status: AppStatus;
  rejectedAt?: "ro" | "hod" | null;
  hasRo?: boolean;
  compact?: boolean;
}) {
  const steps: { key: string; label: string; state: StepState }[] = [
    { key: "submitted", label: "Submitted", state: "done" },
    { key: "ro", label: "Reporting officer", state: "todo" },
    { key: "hod", label: "Head of department", state: "todo" },
    { key: "confirmed", label: "Confirmed", state: "todo" },
  ];
  const set = (key: string, state: StepState) => {
    const s = steps.find((x) => x.key === key);
    if (s) s.state = state;
  };
  if (!hasRo) set("ro", "skipped");
  switch (status) {
    case "waitlisted":
      steps[0] = { key: "submitted", label: "Waiting list", state: "current" };
      break;
    case "pending_ro":
      set("ro", "current");
      break;
    case "pending_hod":
      if (hasRo) set("ro", "done");
      set("hod", "current");
      break;
    case "approved":
    case "completed":
      if (hasRo) set("ro", "done");
      set("hod", "done");
      set("confirmed", "done");
      break;
    case "rejected":
      if (rejectedAt === "hod") {
        if (hasRo) set("ro", "done");
        set("hod", "failed");
      } else set("ro", "failed");
      break;
    case "withdrawn":
      break;
  }

  return (
    <ol className={cn("flex items-center", compact ? "gap-1" : "gap-2")} aria-label="Approval progress">
      {steps.map((s, i) => (
        <li key={s.key} className="flex items-center gap-1">
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full",
              compact ? "" : "pr-1",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                s.state === "done" && "border-[var(--tone-success)] bg-[var(--tone-success)] text-white dark:text-[#0b1620]",
                s.state === "current" && "border-primary bg-primary/10 text-primary ring-2 ring-primary/20",
                s.state === "todo" && "border-border bg-card text-muted-foreground",
                s.state === "failed" && "border-[var(--tone-danger)] bg-[var(--tone-danger)] text-white dark:text-[#0b1620]",
                s.state === "skipped" && "border-dashed border-border text-muted-foreground",
                status === "withdrawn" && i > 0 && "opacity-50",
              )}
            >
              {s.state === "done" ? <Check className="size-3" strokeWidth={3} /> : s.state === "failed" ? <X className="size-3" strokeWidth={3} /> : i + 1}
            </span>
            <span
              className={cn(
                "text-xs whitespace-nowrap",
                compact && "sr-only",
                s.state === "current" ? "font-semibold text-foreground" : "text-muted-foreground",
                s.state === "failed" && "font-semibold text-[var(--tone-danger)]",
              )}
            >
              {s.label}
              {s.state === "skipped" ? " (not needed)" : ""}
              <span className="sr-only">: {s.state === "todo" ? "not yet" : s.state}</span>
            </span>
          </span>
          {i < steps.length - 1 && (
            <span aria-hidden className={cn("h-px bg-border", compact ? "w-3" : "w-6", s.state === "done" && "bg-[var(--tone-success)]")} />
          )}
        </li>
      ))}
    </ol>
  );
}
