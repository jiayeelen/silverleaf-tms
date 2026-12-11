import { connection, NextResponse } from "next/server";
import { DEPLOYMENT_ID } from "@/lib/deployment";

// Which deployment is live right now. Open pages compare it with the one they were built
// with, so they can offer a refresh after an update instead of failing on the next save.
export async function GET() {
  await connection();
  return NextResponse.json({ id: DEPLOYMENT_ID }, { headers: { "Cache-Control": "no-store" } });
}
