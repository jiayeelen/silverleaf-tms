import type { ActionResult } from "./types";

type PgError = { message?: string; code?: string; hint?: string | null; details?: string | null } | null | undefined;

const CONSTRAINT_MESSAGES: Record<string, string> = {
  employees_email_lower_idx: "Another employee already uses this email address.",
  employees_employee_no_key: "Another employee already has this employee number.",
  courses_code_key: "Another course already uses this course ID.",
  departments_code_key: "Another department already uses this code.",
  departments_name_key: "Another department already has this name.",
  job_roles_name_key: "This job role already exists.",
  training_categories_name_key: "This category already exists.",
  mandatory_requirements_code_key: "Another requirement already uses this code.",
  budgets_department_id_fiscal_year_key: "This department already has a budget for that year.",
  expenditures_invoice_idx: "This invoice number has already been recorded.",
  expenditures_application_kind_idx: "This expenditure has already been recorded for the application.",
  applications_one_active_idx: "There is already an active application for this course.",
  course_dates: "The end date must be on or after the start date.",
  course_times: "The end time must be after the start time.",
  course_deadline: "The registration deadline must be on or before the start date.",
  course_mandatory_requirement: "Choose which mandatory requirement this course fulfils.",
  course_seats: "Maximum participants cannot be lower than the seats already taken.",
  grant_not_above_amount: "The grant cannot be more than the amount.",
  grant_needs_source: "Enter the funding source for the grant.",
  paid_needs_date: "Enter the payment date for a paid invoice.",
  requirement_has_target: "Choose who this requirement applies to.",
  record_cert_dates: "The certificate expiry date must be after the issue date.",
  employees_not_own_ro: "An employee cannot be their own reporting officer.",
};

/** Turn a Supabase/Postgres error into a message a person can act on. */
export function friendlyError(err: PgError): string {
  if (!err) return "Something went wrong. Try again.";
  const msg = err.message ?? "";
  if (err.code === "23505" || err.code === "23514" || err.code === "23503") {
    const match = Object.keys(CONSTRAINT_MESSAGES).find((k) => msg.includes(k) || err.details?.includes(k));
    if (match) return CONSTRAINT_MESSAGES[match];
    if (err.code === "23503") return "This item is still in use elsewhere, so it cannot be removed.";
    if (err.code === "23505") return "This would create a duplicate record.";
    return "Some values are not valid. Check the form and try again.";
  }
  if (err.code === "42501" || /row-level security|permission denied/i.test(msg)) {
    return "You do not have permission to do that.";
  }
  if (err.code === "P0001") return msg;
  if (/fetch failed|network/i.test(msg)) return "Could not reach the database. Check your connection and try again.";
  return msg || "Something went wrong. Try again.";
}

export function fail(err: PgError): ActionResult<never> {
  return { ok: false, error: friendlyError(err), hint: err?.hint ?? undefined };
}
