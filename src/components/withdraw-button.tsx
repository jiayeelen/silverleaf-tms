"use client";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { withdrawApplication } from "@/app/actions/applications";
import { fmtDate, todaySG } from "@/lib/format";

export function WithdrawButton({
  applicationId,
  asHR,
  hrOwn,
  approved,
  fee,
  lastDay,
  size = "default",
}: {
  applicationId: string;
  asHR: boolean;
  hrOwn?: boolean;
  approved: boolean;
  fee: number;
  lastDay: string | null;
  size?: "default" | "sm";
}) {
  const pastCutoff = lastDay !== null && todaySG() > lastDay;
  if (pastCutoff) {
    return (
      <Button size={size} variant="outline" disabled title={`The last day to withdraw was ${fmtDate(lastDay)}. Contact HR.`}>
        Withdraw (contact HR)
      </Button>
    );
  }
  const hr = asHR || hrOwn;
  return (
    <ConfirmDialog
      title="Withdraw this application?"
      description={
        asHR
          ? "The employee is notified with your reason. Their seat goes to the next person on the waiting list."
          : "Your seat goes to the next person on the waiting list. You can apply again later if seats remain."
      }
      confirmLabel="Withdraw"
      destructive
      reason={{ label: asHR ? "Reason" : "Reason (optional)", required: asHR }}
      amount={hr && approved && fee > 0 ? { label: "Cancellation charge (S$, optional)", max: fee, hint: "Recorded against the department's budget as a cancellation charge." } : undefined}
      onConfirm={({ reason, amount }) => withdrawApplication({ applicationId, reason, charge: amount })}
      trigger={(open) => (
        <Button size={size} variant="outline" onClick={open}>
          Withdraw
        </Button>
      )}
    />
  );
}
