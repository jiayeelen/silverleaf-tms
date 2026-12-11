import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date.");
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Enter a time.");
const uuid = z.string().uuid();
const optionalUuid = z.union([uuid, z.literal(""), z.null()]).transform((v) => (v ? v : null));
const money = z.coerce.number({ message: "Enter an amount." }).min(0, "Cannot be negative.").max(10_000_000, "Too large.").multipleOf(0.01, "Use at most 2 decimal places.");

export const courseSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, "3–20 capital letters, numbers or hyphens."),
    title: z.string().trim().min(3, "At least 3 characters.").max(200),
    description: z.string().trim().max(5000).default(""),
    category_id: uuid.or(z.literal("")).refine((v) => v !== "", "Choose a category."),
    delivery: z.enum(["internal", "external"]),
    is_mandatory: z.boolean(),
    requirement_id: optionalUuid,
    provider: z.string().trim().min(2, "Enter the provider.").max(150),
    start_date: date,
    end_date: date,
    start_time: time,
    end_time: time,
    venue: z.string().trim().min(2, "Enter the venue.").max(200),
    max_participants: z.coerce.number().int("Whole number.").min(1, "At least 1.").max(1000),
    fee: money,
    training_hours: z.coerce.number().gt(0, "More than 0.").max(500).multipleOf(0.25, "Use quarter hours."),
    registration_deadline: date,
    certificate_validity_months: z.union([z.coerce.number().int().min(1).max(120), z.literal(""), z.null()]).transform((v) => (v === "" || v === null ? null : v)),
    target_department_ids: z.array(uuid).default([]),
    target_job_role_ids: z.array(uuid).default([]),
    status: z.enum(["draft", "published"]),
  })
  .superRefine((v, ctx) => {
    if (v.end_date < v.start_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "Must be on or after the start date." });
    if (v.end_time <= v.start_time) ctx.addIssue({ code: "custom", path: ["end_time"], message: "Must be after the start time." });
    if (v.registration_deadline > v.start_date) ctx.addIssue({ code: "custom", path: ["registration_deadline"], message: "Must be on or before the start date." });
    if (v.is_mandatory && !v.requirement_id) ctx.addIssue({ code: "custom", path: ["requirement_id"], message: "Choose the requirement this course fulfils." });
  });
export type CourseInput = z.input<typeof courseSchema>;

export const employeeSchema = z.object({
  employee_no: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, "3–20 capital letters, numbers or hyphens."),
  full_name: z.string().trim().min(2, "Enter the full name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  phone: z.string().trim().regex(/^[0-9 +()-]{6,20}$/, "Enter a valid phone number.").or(z.literal("")).transform((v) => v || null),
  department_id: uuid.or(z.literal("")).refine((v) => v !== "", "Choose a department."),
  job_role_id: optionalUuid,
  designation: z.string().trim().min(2, "Enter the designation.").max(100),
  reporting_officer_id: optionalUuid,
  hire_date: date,
  is_hr_admin: z.boolean(),
});
export type EmployeeInput = z.input<typeof employeeSchema>;

export const requirementSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "2–20 capital letters, numbers or hyphens."),
    name: z.string().trim().min(3).max(150),
    description: z.string().trim().max(1000).default(""),
    validity_months: z.union([z.coerce.number().int().min(1).max(120), z.literal(""), z.null()]).transform((v) => (v === "" || v === null ? null : v)),
    due_within_days: z.coerce.number().int().min(1, "At least 1 day.").max(730),
    applies_to_all: z.boolean(),
    department_ids: z.array(uuid).default([]),
    job_role_ids: z.array(uuid).default([]),
    designations: z.array(z.string().trim().min(2).max(100)).default([]),
    is_active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.applies_to_all && !v.department_ids.length && !v.job_role_ids.length && !v.designations.length) {
      ctx.addIssue({ code: "custom", path: ["applies_to_all"], message: "Choose who this applies to: everyone, or at least one department, job role or designation." });
    }
  });
export type RequirementInput = z.input<typeof requirementSchema>;

export const expenditureSchema = z
  .object({
    department_id: uuid.or(z.literal("")).refine((v) => v !== "", "Choose a department."),
    fiscal_year: z.coerce.number().int().min(2000).max(2100),
    kind: z.enum(["course_fee", "cancellation_charge", "other"]),
    course_id: optionalUuid,
    description: z.string().trim().min(3, "At least 3 characters.").max(300),
    amount: money.refine((v) => v > 0, "Must be more than 0."),
    grant_amount: money,
    funding_source: z.string().trim().max(150).or(z.literal("")).transform((v) => v || null),
    invoice_no: z.string().trim().regex(/^[A-Za-z0-9/_-]{3,40}$/, "3–40 letters, numbers, / _ or -.").or(z.literal("")).transform((v) => v || null),
    invoice_date: date.or(z.literal("")).transform((v) => v || null),
    payment_status: z.enum(["unpaid", "partially_paid", "paid"]),
    paid_on: date.or(z.literal("")).transform((v) => v || null),
  })
  .superRefine((v, ctx) => {
    if (v.grant_amount > v.amount) ctx.addIssue({ code: "custom", path: ["grant_amount"], message: "Cannot be more than the amount." });
    if (v.grant_amount > 0 && !v.funding_source) ctx.addIssue({ code: "custom", path: ["funding_source"], message: "Enter the grant or funding source." });
    if (v.payment_status === "paid" && !v.paid_on) ctx.addIssue({ code: "custom", path: ["paid_on"], message: "Enter the payment date." });
  });
export type ExpenditureInput = z.input<typeof expenditureSchema>;

export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = String(i.path[0] ?? "form");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}
