"use client";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { decideApplication } from "@/app/actions/applications";
import { dateRange } from "@/lib/format";

type CourseInfo = { title: string; start_date: string; end_date: string };

/** Approve and reject for one application. The course is named everywhere so a person with several applications is never ambiguous. */
export function DecisionButtons({
  applicationId,
  stage,
  employee,
  course,
  size = "default",
}: {
  applicationId: string;
  stage: "ro" | "hod";
  employee: string;
  course: CourseInfo;
  size?: "default" | "sm";
}) {
  const which = `${course.title} (${dateRange(course.start_date, course.end_date)})`;
  return (
    <>
      <ConfirmDialog
        title={`Approve ${employee}'s application for ${which}?`}
        description={stage === "ro" ? "Confirm you can release them on these dates. It then goes to the head of department." : "This confirms their place and commits the cost to your department's budget."}
        confirmLabel="Approve"
        reason={{ label: "Comment (optional)" }}
        extra={{
          label: "Over-budget justification",
          hint: "Explain why this training should go ahead despite the budget. At least 10 characters.",
          showWhen: (r) => r.hint === "budget_justification_required",
        }}
        onConfirm={({ reason, extra }) => decideApplication({ applicationId, decision: "approve", comment: reason, justification: extra })}
        trigger={(open) => (
          <Button size={size} onClick={open} aria-label={`Approve ${employee}: ${course.title}`}>
            <Check /> Approve
          </Button>
        )}
      />
      <ConfirmDialog
        title={`Reject ${employee}'s application for ${which}?`}
        description="The employee sees your reason. The held seat is released to the waiting list."
        confirmLabel="Reject"
        destructive
        reason={{ label: "Reason for rejection", required: true, placeholder: "For example: the ward is short-staffed that week." }}
        onConfirm={({ reason }) => decideApplication({ applicationId, decision: "reject", comment: reason })}
        trigger={(open) => (
          <Button size={size} variant="outline" onClick={open} aria-label={`Reject ${employee}: ${course.title}`}>
            <X /> Reject
          </Button>
        )}
      />
    </>
  );
}
