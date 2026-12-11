"use client";
import { useState } from "react";
import { KeyRound, MoreHorizontal, UserCheck, UserPlus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { createLogin, resetPassword, setEmployeeActive } from "@/app/actions/employees";
import type { Employee } from "@/lib/types";
import { TempPasswordDialog } from "./temp-password";

type Pending = "login" | "reset" | "deactivate" | "reactivate" | null;

export function EmployeeMenu({ employee, isMe, canManageLogins }: { employee: Employee; isMe: boolean; canManageLogins: boolean }) {
  const [confirm, setConfirm] = useState<Pending>(null);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  const items: { key: Pending; label: string; icon: React.ReactNode }[] = [];
  if (canManageLogins && !employee.user_id && employee.is_active) items.push({ key: "login", label: "Create sign-in", icon: <UserPlus /> });
  if (canManageLogins && employee.user_id && employee.is_active && !isMe) items.push({ key: "reset", label: "Reset password", icon: <KeyRound /> });
  if (!isMe) items.push(employee.is_active ? { key: "deactivate", label: "Deactivate", icon: <UserX /> } : { key: "reactivate", label: "Reactivate", icon: <UserCheck /> });
  if (!items.length) return null;

  const dialog = (key: Exclude<Pending, null>, props: Omit<React.ComponentProps<typeof ConfirmDialog>, "trigger" | "open" | "onOpenChange">) => (
    <ConfirmDialog key={key} {...props} open={confirm === key} onOpenChange={(o) => setConfirm(o ? key : null)} />
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`More actions for ${employee.full_name}`} />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {items.map((i) => (
            <DropdownMenuItem key={i.key} onClick={() => setConfirm(i.key)} variant={i.key === "deactivate" ? "destructive" : "default"}>
              {i.icon} {i.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog("login", {
        title: `Create a sign-in for ${employee.full_name}?`,
        description: `A sign-in is created for ${employee.email} with a temporary password that you pass on. They must change it at first sign-in.`,
        confirmLabel: "Create sign-in",
        onConfirm: async () => {
          const r = await createLogin(employee.id);
          if (r.ok && r.data) setTemp({ email: employee.email, password: r.data.tempPassword });
          return r;
        },
      })}
      {dialog("reset", {
        title: `Reset ${employee.full_name}'s password?`,
        description: "Their current password stops working at once. You will see a temporary password to pass on.",
        confirmLabel: "Reset password",
        destructive: true,
        onConfirm: async () => {
          const r = await resetPassword(employee.id);
          if (r.ok && r.data) setTemp({ email: employee.email, password: r.data.tempPassword });
          return r;
        },
      })}
      {dialog("deactivate", {
        title: `Deactivate ${employee.full_name}?`,
        description: "They can no longer sign in, and they are left out of compliance figures. Their training history is kept. People who report to them need a new reporting officer.",
        confirmLabel: "Deactivate",
        destructive: true,
        onConfirm: () => setEmployeeActive(employee.id, false),
      })}
      {dialog("reactivate", {
        title: `Reactivate ${employee.full_name}?`,
        description: "They can sign in again if they have a sign-in.",
        confirmLabel: "Reactivate",
        onConfirm: () => setEmployeeActive(employee.id, true),
      })}
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </>
  );
}
