import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { REPORTS } from "@/lib/reports";
import { todaySG } from "@/lib/format";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requireViewer("hr");
  const year = todaySG().slice(0, 4);
  return (
    <>
      <PageHeader title="Reports" description="Download reports as Excel, CSV or PDF. Exports contain confidential staff information: store and share them securely." />
      <ul className="grid gap-3 md:grid-cols-2">
        {Object.entries(REPORTS).map(([key, r]) => (
          <li key={key} className="flex items-start justify-between gap-4 rounded-lg border bg-card p-4">
            <div>
              <h2 className="font-medium">{r.label}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
              {key === "dashboard" && <p className="mt-1 text-xs text-muted-foreground">This year. Use the dashboard filters for another period or department.</p>}
              {key === "budget" && <p className="mt-1 text-xs text-muted-foreground">{year}. Use the Budget page for other years.</p>}
            </div>
            <ExportMenu report={key} params={key === "budget" ? { year } : {}} label="Download" />
          </li>
        ))}
      </ul>
    </>
  );
}
