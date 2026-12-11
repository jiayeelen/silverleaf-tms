"use client";
import { ErrorView } from "@/components/error-view";

// Keeps the sidebar and header when a page inside the app fails.
export default function AppError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorView {...props} />;
}
