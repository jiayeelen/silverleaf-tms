"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2, MailCheck, MailWarning, MailX, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/page-header";
import { NativeSelect } from "@/components/form-controls";
import { useAction } from "@/components/use-action";
import { markNotificationsRead } from "@/app/actions/notifications";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/types";

const KIND_LABEL: Record<string, string> = {
  application_status: "Application status",
  approval_needed: "Approval needed",
  waitlist: "Waiting list",
  training_cancelled: "Training cancelled",
  upcoming_training: "Upcoming training",
  certificate_expiry: "Certificate expiry",
  mandatory_training: "Mandatory training",
  certificate: "Certificate",
};

function EmailState({ n }: { n: Notification }) {
  const base = "inline-flex items-center gap-1 text-xs";
  switch (n.email_status) {
    case "sent":
      return <span className={cn(base, "text-[var(--tone-success)]")}><MailCheck className="size-3.5" /> Email sent {fmtDateTime(n.emailed_at)}{n.email_error ? ` · ${n.email_error}` : ""}</span>;
    case "failed":
      return <span className={cn(base, "text-[var(--tone-danger)]")}><MailX className="size-3.5" /> Email failed: {n.email_error}</span>;
    case "pending":
      return <span className={cn(base, "text-muted-foreground")}><MailWarning className="size-3.5" /> Email queued, not sent yet</span>;
    default:
      return <span className={cn(base, "text-muted-foreground")}><MailX className="size-3.5" /> Email not sent: email is not set up</span>;
  }
}

export function NotificationList({ items }: { items: Notification[] }) {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [kind, setKind] = useState("");
  const { pending, run } = useAction();
  const shown = items.filter((n) => (filter === "all" || !n.read_at) && (!kind || n.kind === kind));
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border p-0.5" role="group" aria-label="Show">
          <Button size="sm" variant={filter === "all" ? "secondary" : "ghost"} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</Button>
          <Button size="sm" variant={filter === "unread" ? "secondary" : "ghost"} aria-pressed={filter === "unread"} onClick={() => setFilter("unread")}>Unread ({unread})</Button>
        </div>
        <NativeSelect aria-label="Type" className="w-52" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All types</option>
          {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </NativeSelect>
        <Button className="ml-auto" size="sm" variant="outline" disabled={pending || unread === 0} onClick={() => run(() => markNotificationsRead(null))}>
          {pending && <Loader2 className="animate-spin" />} Mark all as read
        </Button>
      </div>
      {shown.length === 0 ? (
        <EmptyState title={items.length ? "No notifications match" : "No notifications yet"}>
          You will be notified about application decisions, waiting list changes, upcoming training and expiring certificates.
        </EmptyState>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {shown.map((n) => (
            <li key={n.id} className={cn("grid gap-1 px-4 py-3", !n.read_at && "bg-accent/40")}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {!n.read_at && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}
                <span className="text-sm font-medium">{n.title}</span>
                <span className="text-xs text-muted-foreground">{KIND_LABEL[n.kind] ?? n.kind} · {fmtDateTime(n.created_at)}</span>
              </div>
              <p className="text-sm text-muted-foreground">{n.body}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Smartphone className="size-3.5" /> In-app</span>
                <EmailState n={n} />
                <span className="ml-auto flex gap-2">
                  {n.link && <Button size="xs" variant="link" render={<Link href={n.link} />}>Open</Button>}
                  {!n.read_at && <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => markNotificationsRead([n.id]))}>Mark as read</Button>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
