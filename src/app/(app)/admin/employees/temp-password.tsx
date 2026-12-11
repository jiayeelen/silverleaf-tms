"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Shows a new temporary password once. It is not stored anywhere readable; the employee must change it at first sign-in. */
export function TempPasswordDialog({ value, onClose }: { value: { email: string; password: string } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog open={value !== null} onOpenChange={(o) => { if (!o) { setCopied(false); onClose(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Temporary password</DialogTitle>
          <DialogDescription>
            Give this to the employee through a secure channel. It is shown only once. They must choose a new password when they first sign in. No email was sent.
          </DialogDescription>
        </DialogHeader>
        {value && (
          <dl className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
            <div><dt className="text-xs text-muted-foreground">Email</dt><dd>{value.email}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Temporary password</dt><dd className="font-mono text-base tracking-wide">{value.password}</dd></div>
          </dl>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={async () => {
              if (!value) return;
              await navigator.clipboard.writeText(value.password);
              setCopied(true);
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy password"}
          </Button>
          <Button onClick={() => { setCopied(false); onClose(); }}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
