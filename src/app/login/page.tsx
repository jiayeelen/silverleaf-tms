import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/env";
import { LoginForm, DemoButtons } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="grid min-h-svh lg:grid-cols-[1fr_minmax(0,520px)]">
      <div className="hidden flex-col justify-between border-r bg-card p-10 lg:flex">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Mark />
          Silverleaf General Hospital
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight">Training, approvals and certification in one place.</h1>
          <p className="mt-3 text-muted-foreground">
            Apply for courses, follow each approval from your reporting officer to your head of department, and keep mandatory
            certifications current.
          </p>
          <ol className="mt-8 grid gap-3 text-sm">
            {["Employee applies and a seat is held", "Reporting officer checks manpower", "Head of department checks budget", "Place confirmed, attendance recorded, certificate issued"].map((s, i) => (
              <li key={s} className="flex items-center gap-3">
                <span className="flex size-6 items-center justify-center rounded-full border text-xs font-semibold text-primary">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 text-sm font-semibold lg:hidden">
            <Mark />
            Silverleaf General Hospital
          </div>
          <h2 className="text-xl font-semibold">Sign in to Training Management</h2>
          <p className="mt-1 text-sm text-muted-foreground">Use the email address HR registered for you.</p>
          <Suspense fallback={<div className="mt-6 grid gap-3" aria-busy="true"><Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" /></div>}>
            <SignIn searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function SignIn({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : undefined;
  return (
    <>
      <LoginForm next={nextPath} />
      {isDemoMode() && (
        <div className="mt-8 border-t pt-6">
          <h3 className="text-sm font-semibold">Try a demo account</h3>
          <p className="mt-1 text-xs text-muted-foreground">Each one sees a different dashboard and has different permissions.</p>
          <DemoButtons accounts={DEMO_ACCOUNTS.map((a) => ({ key: a.key, label: a.label, who: a.who }))} next={nextPath} />
        </div>
      )}
    </>
  );
}

function Mark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 text-primary">
      <rect x="1" y="1" width="22" height="22" rx="5" fill="currentColor" />
      <path d="M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4z" fill="var(--card)" />
    </svg>
  );
}
