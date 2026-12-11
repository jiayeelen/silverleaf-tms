import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Download a certificate. Access is enforced twice: row-level security on training_records
// (can this user see the record?) and storage policies on the private bucket (own folder or HR).
// The file is served through a signed URL that expires after 60 seconds.
export async function GET(_req: Request, ctx: RouteContext<"/api/certificates/[recordId]">) {
  const { recordId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(recordId)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Sign in to download certificates.", { status: 401 });
  const { data: rec } = await supabase.from("training_records").select("certificate_path, title").eq("id", recordId).maybeSingle();
  if (!rec?.certificate_path) return new NextResponse("Certificate not found.", { status: 404 });
  const filename = `${rec.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}-certificate.pdf`;
  const { data, error } = await supabase.storage.from("certificates").createSignedUrl(rec.certificate_path, 60, { download: filename });
  if (error || !data) return new NextResponse("You do not have permission to download this certificate.", { status: 403 });
  return NextResponse.redirect(data.signedUrl);
}
