import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ChangePasswordForm } from "./form";

export const metadata: Metadata = { title: "Set a new password" };

async function RequireSignIn({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return children;
}

export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="text-xl font-semibold">Set a new password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          HR gave you a temporary password. Choose your own: at least 12 characters with upper and lower case letters and a number.
        </p>
        <Suspense fallback={<p className="mt-6 text-sm text-muted-foreground" role="status">Loading…</p>}>
          <RequireSignIn>
            <ChangePasswordForm />
          </RequireSignIn>
        </Suspense>
      </div>
    </main>
  );
}
