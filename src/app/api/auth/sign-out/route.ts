import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Sign-out is a plain route rather than a server action: its address never changes between
// deployments, so it keeps working on a page that was opened before an update.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  // "local" ends only this browser's session. The default ("global") would also sign out everyone
  // else using the same account, which matters for the shared demo accounts.
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
