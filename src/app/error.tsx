"use client";
import { ErrorView } from "@/components/error-view";

export default function RootError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="min-h-svh px-4">
      <ErrorView {...props} />
    </main>
  );
}
