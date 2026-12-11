import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { buildReport, REPORTS, type ReportKey } from "@/lib/reports";
import { toCSV, toPDF, toXLSX } from "@/lib/export";

const TYPES = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

export async function GET(req: Request, ctx: RouteContext<"/api/export/[report]">) {
  const { report } = await ctx.params;
  if (!(report in REPORTS)) return new NextResponse("Unknown report.", { status: 404 });
  const url = new URL(req.url);
  const format = (url.searchParams.get("format") ?? "csv") as keyof typeof TYPES;
  if (!(format in TYPES)) return new NextResponse("Use format=csv, xlsx or pdf.", { status: 400 });

  const viewer = await getViewer();
  if (!viewer) return new NextResponse("Sign in to export reports.", { status: 401 });
  const supabase = await createClient();
  const r = await buildReport(report as ReportKey, supabase, viewer, url.searchParams);
  if ("error" in r) return new NextResponse(r.error, { status: r.status });

  const body = format === "csv" ? toCSV(r) : format === "xlsx" ? await toXLSX(r) : toPDF(r);
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${r.filename}.${format}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
