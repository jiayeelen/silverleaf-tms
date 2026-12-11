"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { viewerFor } from "@/lib/auth";
import { fail } from "@/lib/errors";
import { afterMutation } from "@/lib/mutation";
import type { ActionResult, AppStatus } from "@/lib/types";

const id = z.string().uuid();
const SIGNED_OUT: ActionResult<never> = { ok: false, error: "Your session has ended. Sign in again." };

export async function applyForCourse(courseId: string): Promise<ActionResult<{ status: AppStatus }>> {
  if (!id.safeParse(courseId).success) return { ok: false, error: "Invalid course." };
  if (!(await viewerFor())) return SIGNED_OUT;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_for_course", { p_course_id: courseId });
  if (error) return fail(error);
  afterMutation();
  const status = (data as { status: AppStatus }).status;
  return {
    ok: true,
    data: { status },
    message: status === "waitlisted" ? "The course is full. You have been added to the waiting list." : "Application submitted. A seat is held while it is approved.",
  };
}

const decision = z.object({
  applicationId: id,
  decision: z.enum(["approve", "reject"]),
  comment: z.string().trim().max(500).optional(),
  justification: z.string().trim().max(500).optional(),
});

export async function decideApplication(input: z.input<typeof decision>): Promise<ActionResult> {
  const parsed = decision.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some details are missing or too long." };
  const { applicationId, decision: d, comment, justification } = parsed.data;
  if (d === "reject" && (comment?.length ?? 0) < 3) return { ok: false, error: "Give a reason for rejecting this application." };
  if (!(await viewerFor("approver"))) return { ok: false, error: "You do not have permission to approve applications." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("decide_application", {
    p_application_id: applicationId,
    p_decision: d,
    p_comment: comment || null,
    p_justification: justification || null,
  });
  if (error) return fail(error);
  afterMutation();
  const status = (data as { status: AppStatus }).status;
  return {
    ok: true,
    message: d === "reject" ? "Application rejected. The employee has been notified." : status === "pending_hod" ? "Approved. Sent to the head of department." : "Approved. The registration is confirmed.",
  };
}

const withdrawal = z.object({
  applicationId: id,
  reason: z.string().trim().max(500).optional(),
  charge: z.number().min(0).max(1_000_000).optional(),
});

export async function withdrawApplication(input: z.input<typeof withdrawal>): Promise<ActionResult> {
  const parsed = withdrawal.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some details are not valid." };
  if (!(await viewerFor())) return SIGNED_OUT;
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_application", {
    p_application_id: parsed.data.applicationId,
    p_reason: parsed.data.reason || null,
    p_cancellation_charge: parsed.data.charge ?? 0,
  });
  if (error) return fail(error);
  afterMutation();
  return { ok: true, message: "Application withdrawn. The seat has been released." };
}
