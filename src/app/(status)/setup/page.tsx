import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Setup needed" };

export default function SetupPage() {
  if (isSupabaseConfigured) redirect("/login");
  return (
    <div className="max-w-lg">
      <h1 className="text-xl font-semibold">Connect a Supabase database to start</h1>
      <p className="mt-2 text-sm text-muted-foreground">The app is running, but it has no database settings yet.</p>
      <ol className="mt-6 grid list-decimal gap-2 pl-5 text-sm">
        <li>Create a project at supabase.com.</li>
        <li>Copy <code className="rounded bg-muted px-1">.env.example</code> to <code className="rounded bg-muted px-1">.env.local</code> and fill in the Supabase URL and keys. On Vercel, add them under Project Settings → Environment Variables.</li>
        <li>Run <code className="rounded bg-muted px-1">npm run db:migrate</code> and <code className="rounded bg-muted px-1">npm run db:seed</code>.</li>
        <li>Restart the app (or redeploy on Vercel).</li>
      </ol>
      <p className="mt-6 text-xs text-muted-foreground">Full instructions are in README.md.</p>
    </div>
  );
}
