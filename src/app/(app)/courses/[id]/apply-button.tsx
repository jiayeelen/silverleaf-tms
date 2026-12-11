"use client";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { applyForCourse } from "@/app/actions/applications";
import { fmtMoney } from "@/lib/format";

export function ApplyButton({ courseId, title, full, fee }: { courseId: string; title: string; full: boolean; fee: number }) {
  return (
    <ConfirmDialog
      title={full ? "Join the waiting list?" : "Apply for this course?"}
      description={
        <>
          <strong className="font-medium text-foreground">{title}</strong>
          <br />
          {full
            ? "You will be told as soon as a seat opens. Your application then goes to your reporting officer and head of department."
            : "Your reporting officer reviews it first, then your head of department."}
          {fee > 0 && ` The fee of ${fmtMoney(fee)} is charged to your department's training budget.`}
        </>
      }
      confirmLabel={full ? "Join waiting list" : "Submit application"}
      onConfirm={() => applyForCourse(courseId)}
      trigger={(open) => (
        <Button size="lg" onClick={open}>
          {full ? "Join waiting list" : "Apply"}
        </Button>
      )}
    />
  );
}
