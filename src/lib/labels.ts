import type { AppStatus, Attendance, ComplianceStatus, Course, EmailStatus, ExpenditureKind, PaymentStatus } from "./types";
import { todaySG } from "./format";

export type Tone = "neutral" | "info" | "progress" | "success" | "warning" | "danger" | "muted";

export const APP_STATUS: Record<AppStatus, { label: string; tone: Tone }> = {
  pending_ro: { label: "Pending RO approval", tone: "progress" },
  pending_hod: { label: "Pending HOD approval", tone: "progress" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  waitlisted: { label: "Waitlisted", tone: "warning" },
  withdrawn: { label: "Withdrawn", tone: "muted" },
  completed: { label: "Completed", tone: "info" },
};
export const APP_STATUSES = Object.keys(APP_STATUS) as AppStatus[];

export const ATTENDANCE: Record<Attendance, { label: string; tone: Tone }> = {
  attended: { label: "Attended", tone: "success" },
  absent: { label: "Absent", tone: "danger" },
  incomplete: { label: "Incomplete", tone: "warning" },
};

export const COMPLIANCE: Record<ComplianceStatus, { label: string; tone: Tone }> = {
  completed: { label: "Completed", tone: "success" },
  expiring: { label: "Expiring", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  pending: { label: "Pending", tone: "progress" },
};

export const PAYMENT: Record<PaymentStatus, { label: string; tone: Tone }> = {
  unpaid: { label: "Unpaid", tone: "warning" },
  partially_paid: { label: "Partly paid", tone: "progress" },
  paid: { label: "Paid", tone: "success" },
};

export const EXPENDITURE_KIND: Record<ExpenditureKind, string> = {
  course_fee: "Course fee",
  cancellation_charge: "Cancellation charge",
  other: "Other",
};

export const EMAIL: Record<EmailStatus, { label: string; tone: Tone }> = {
  pending: { label: "Email queued", tone: "progress" },
  not_configured: { label: "Email not sent: email is not set up", tone: "muted" },
  sent: { label: "Email sent", tone: "success" },
  failed: { label: "Email failed", tone: "danger" },
};

export const EVENT_LABEL: Record<string, string> = {
  submitted: "Application submitted",
  waitlisted: "Added to waiting list",
  promoted_from_waitlist: "Seat allocated from waiting list",
  approved_by_ro: "Approved by reporting officer",
  rejected_by_ro: "Rejected by reporting officer",
  approved_by_hod: "Approved by head of department",
  approved_by_ro_and_hod: "Approved (reporting officer is also head of department)",
  rejected_by_hod: "Rejected by head of department",
  withdrawn: "Withdrawn by employee",
  withdrawn_by_hr: "Withdrawn by HR",
  course_cancelled: "Course cancelled",
  attendance_recorded: "Attendance recorded",
  record_corrected: "Training record corrected",
};

export type CourseState = "draft" | "open" | "full" | "closed" | "in_progress" | "ended" | "cancelled";
export const COURSE_STATE: Record<CourseState, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "muted" },
  open: { label: "Open", tone: "success" },
  full: { label: "Full: waiting list", tone: "warning" },
  closed: { label: "Registration closed", tone: "neutral" },
  in_progress: { label: "In progress", tone: "info" },
  ended: { label: "Ended", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export function courseState(c: Pick<Course, "status" | "start_date" | "end_date" | "registration_deadline" | "seats_taken" | "max_participants">, today = todaySG()): CourseState {
  if (c.status === "draft") return "draft";
  if (c.status === "cancelled") return "cancelled";
  if (c.end_date < today) return "ended";
  if (c.start_date <= today) return "in_progress";
  if (c.registration_deadline < today) return "closed";
  if (c.seats_taken >= c.max_participants) return "full";
  return "open";
}

export const PENDING_STATUSES: AppStatus[] = ["pending_ro", "pending_hod"];
export const ACTIVE_STATUSES: AppStatus[] = ["pending_ro", "pending_hod", "approved", "waitlisted"];
