import { Skeleton } from "@/components/ui/skeleton";

/** Shown while the signed-in user's layout loads. */
export function AppShellSkeleton() {
  return (
    <div className="flex min-h-svh" aria-busy="true" aria-label="Loading">
      <div className="hidden w-64 shrink-0 border-r bg-sidebar p-3 md:block">
        <Skeleton className="mb-6 h-10 w-full" />
        {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="mb-2 h-7 w-full" />)}
      </div>
      <div className="flex-1">
        <div className="h-14 border-b" />
        <PageSkeleton />
      </div>
    </div>
  );
}

/** Shown while a page's data loads. */
export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1400px] p-4 md:p-6" aria-busy="true">
      <span className="sr-only" role="status">Loading…</span>
      <Skeleton className="mb-2 h-8 w-64" />
      <Skeleton className="mb-6 h-4 w-96 max-w-full" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20" />)}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
