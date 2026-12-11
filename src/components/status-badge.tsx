import { cn } from "@/lib/utils";
import { APP_STATUS, ATTENDANCE, COMPLIANCE, COURSE_STATE, EMAIL, PAYMENT, type CourseState, type Tone } from "@/lib/labels";
import type { AppStatus, Attendance, ComplianceStatus, EmailStatus, PaymentStatus } from "@/lib/types";

const TONE_CLASS: Record<Tone, string> = {
  neutral: "[--t:var(--tone-neutral)]",
  info: "[--t:var(--tone-info)]",
  progress: "[--t:var(--tone-progress)]",
  success: "[--t:var(--tone-success)]",
  warning: "[--t:var(--tone-warning)]",
  danger: "[--t:var(--tone-danger)]",
  muted: "[--t:var(--tone-muted)]",
};

/** Status pill: tinted background, coloured dot and text, so colour is never the only signal. */
export function Pill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        "border-[color-mix(in_oklab,var(--t)_28%,transparent)] bg-[color-mix(in_oklab,var(--t)_10%,transparent)] text-[var(--t)]",
        TONE_CLASS[tone],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-[var(--t)]" />
      {children}
    </span>
  );
}

export function AppStatusBadge({ status }: { status: AppStatus }) {
  const s = APP_STATUS[status];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}
export function AttendanceBadge({ value }: { value: Attendance }) {
  const s = ATTENDANCE[value];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}
export function ComplianceBadge({ value, overdue }: { value: ComplianceStatus; overdue?: boolean }) {
  const s = COMPLIANCE[value];
  return <Pill tone={overdue && value === "pending" ? "danger" : s.tone}>{overdue && value === "pending" ? "Overdue" : s.label}</Pill>;
}
export function CourseStateBadge({ state }: { state: CourseState }) {
  const s = COURSE_STATE[state];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}
export function PaymentBadge({ value }: { value: PaymentStatus }) {
  const s = PAYMENT[value];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}
export function EmailBadge({ value }: { value: EmailStatus }) {
  const s = EMAIL[value];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}
