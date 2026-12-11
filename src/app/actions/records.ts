"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import type { ActionResult } from "@/lib/types";

const NOT_HR: ActionResult<never> = { ok: false, error: "Only HR administrators can manage training records." };
const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optDate = z.union([date, z.literal(""), z.null()]).transform((v) => v || null);

const entries = z
  .array(z.object({ application_id: uuid, attendance: z.enum(["attended", "absent", "incomplete"]), actual_hours: z.number().min(0).max(500).nullable() }))
  .min(1, "Select at least one participant.")
  .max(1000);

export async function recordAttendance(courseId: string, input: z.input<typeof entries>): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = entries.safeParse(input);
  if (!uuid.safeParse(courseId).success || !parsed.success) return { ok: false, error: parsed.success ? "Invalid course." : parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_attendance", { p_course_id: courseId, p_entries: parsed.data });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: `Attendance saved for ${data} ${data === 1 ? "person" : "people"}.` };
}

const correction = z.object({
  recordId: uuid,
  attendance: z.enum(["attended", "absent", "incomplete"]),
  actual_hours: z.coerce.number().min(0, "Cannot be negative.").max(500),
  certificate_issued_on: optDate,
  certificate_expires_on: optDate,
  remarks: z.string().trim().max(1000).optional(),
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(500),
});

export async function correctRecord(input: z.input<typeof correction>): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = correction.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  if (v.certificate_issued_on && v.certificate_expires_on && v.certificate_expires_on < v.certificate_issued_on) {
    return { ok: false, error: "The expiry date must be after the issue date." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_training_record", {
    p_record_id: v.recordId,
    p_attendance: v.attendance,
    p_actual_hours: v.actual_hours,
    p_certificate_issued_on: v.certificate_issued_on,
    p_certificate_expires_on: v.certificate_expires_on,
    p_remarks: v.remarks ?? null,
    p_reason: v.reason,
  });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: "Record corrected. The change and reason are in the audit log." };
}

const external = z
  .object({
    employee_id: uuid,
    title: z.string().trim().min(3, "At least 3 characters.").max(200),
    provider: z.string().trim().max(150).optional(),
    category_id: z.union([uuid, z.literal("")]).transform((v) => v || null),
    requirement_id: z.union([uuid, z.literal("")]).transform((v) => v || null),
    start_date: date,
    end_date: date,
    actual_hours: z.coerce.number().min(0).max(500),
    certificate_issued_on: optDate,
    certificate_expires_on: optDate,
    remarks: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.end_date >= v.start_date, { message: "The end date must be on or after the start date.", path: ["end_date"] });

export async function addExternalRecord(input: z.input<typeof external>): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  const parsed = external.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_training_record", {
    p_employee_id: v.employee_id,
    p_title: v.title,
    p_provider: v.provider ?? null,
    p_category_id: v.category_id,
    p_requirement_id: v.requirement_id,
    p_start_date: v.start_date,
    p_end_date: v.end_date,
    p_actual_hours: v.actual_hours,
    p_certificate_issued_on: v.certificate_issued_on,
    p_certificate_expires_on: v.certificate_expires_on,
    p_remarks: v.remarks ?? null,
  });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: "Training record added." };
}

/**
 * Called after the browser uploaded a PDF straight to the private bucket (HR-only storage policy).
 * Verifies the file really is a PDF under 5 MB before linking it; otherwise deletes it.
 */
export async function attachCertificate(recordId: string, path: string): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!uuid.safeParse(recordId).success || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}-[a-z0-9]{8,40}\.pdf$/.test(path)) {
    return { ok: false, error: "Invalid upload." };
  }
  const supabase = await createClient();
  const bucket = supabase.storage.from("certificates");
  const { data: file, error: dlErr } = await bucket.download(path);
  if (dlErr || !file) return { ok: false, error: "The upload could not be read. Try again." };
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const isPdf = String.fromCharCode(...head) === "%PDF-";
  if (!isPdf || file.size > 5 * 1024 * 1024) {
    await bucket.remove([path]);
    return { ok: false, error: !isPdf ? "That file is not a valid PDF." : "The PDF must be 5 MB or smaller." };
  }
  const { data: oldPath, error } = await supabase.rpc("set_certificate", { p_record_id: recordId, p_path: path });
  if (error) {
    await bucket.remove([path]);
    return fail(error);
  }
  if (oldPath && oldPath !== path) await bucket.remove([oldPath as string]);
  afterMutation();
  return { ok: true, message: "Certificate uploaded. The employee has been notified." };
}
