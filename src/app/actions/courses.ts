"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import { courseSchema, fieldErrors, type CourseInput } from "@/lib/schemas";
import type { ActionResult } from "@/lib/types";

const NOT_HR: ActionResult<never> = { ok: false, error: "Only HR administrators can manage courses." };

export async function saveCourse(id: string | null, input: CourseInput): Promise<ActionResult<{ id: string }>> {
  const viewer = await viewerFor("hr");
  if (!viewer) return NOT_HR;
  const parsed = courseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const row = { ...v, requirement_id: v.is_mandatory ? v.requirement_id : null };
  const supabase = await createClient();
  if (id) {
    if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid course." };
    const { error } = await supabase.from("courses").update(row).eq("id", id);
    if (error) return fail(error);
    afterMutation();
    return { ok: true, data: { id }, message: "Course saved." };
  }
  const { data, error } = await supabase.from("courses").insert({ ...row, created_by: viewer.employee.id }).select("id").single();
  if (error) return fail(error);
  afterMutation();
  return { ok: true, data: { id: data.id }, message: v.status === "published" ? "Course published." : "Draft saved." };
}

export async function setCourseStatus(id: string, status: "draft" | "published"): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid course." };
  const supabase = await createClient();
  const { error } = await supabase.from("courses").update({ status }).eq("id", id);
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: status === "published" ? "Course published. Employees can now apply." : "Course moved back to draft." };
}

export async function cancelCourse(id: string, reason: string): Promise<ActionResult> {
  if (!(await viewerFor("hr"))) return NOT_HR;
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid course." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_course", { p_course_id: id, p_reason: reason });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: `Course cancelled. ${data} ${data === 1 ? "person was" : "people were"} notified.` };
}
