import { Suspense } from "react";
import { cookies } from "next/headers";
import { AppShellSkeleton } from "./skeletons";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/app-sidebar";
import { HeaderActions } from "@/components/header-actions";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Everything here depends on the signed-in user, so it streams in behind a boundary
// (Cache Components); pages get their own boundary from loading.tsx.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AppFrame>{children}</AppFrame>
    </Suspense>
  );
}

async function AppFrame({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const me = viewer.employee.id;

  const [unread, approvals, hrApprovals] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", me).is("read_at", null),
    supabase
      .from("applications")
      .select("id", { count: "exact", head: true })
      .or(`and(status.eq.pending_ro,ro_id.eq.${me}),and(status.eq.pending_hod,hod_id.eq.${me})`),
    viewer.isHR
      ? supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending_hod").is("hod_id", null)
      : Promise.resolve({ count: 0 }),
  ]);

  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <AppSidebar
        roles={{ hr: viewer.isHR, ro: viewer.isRO, hod: viewer.isHOD, approver: viewer.isApprover }}
        counts={{ approvals: (approvals.count ?? 0) + (hrApprovals.count ?? 0) }}
        user={{ name: viewer.employee.full_name, designation: viewer.employee.designation }}
      />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mx-1 h-5" />
          <span className="truncate text-sm text-muted-foreground">{viewer.employee.department?.name}</span>
          <HeaderActions unread={unread.count ?? 0} name={viewer.employee.full_name} email={viewer.email} />
        </header>
        <div id="main" className="mx-auto w-full max-w-[1400px] flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
