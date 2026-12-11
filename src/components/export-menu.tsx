"use client";
import { Download, FileSpreadsheet, FileText, Sheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Download a report as Excel, CSV or PDF. `params` are passed to /api/export/<report>. */
export function ExportMenu({ report, params = {}, label = "Export" }: { report: string; params?: Record<string, string | undefined>; label?: string }) {
  const href = (format: string) => {
    const q = new URLSearchParams({ format });
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    return `/api/export/${report}?${q.toString()}`;
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        <Download /> {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem render={<a href={href("xlsx")} download />}><FileSpreadsheet /> Excel (.xlsx)</DropdownMenuItem>
        <DropdownMenuItem render={<a href={href("csv")} download />}><Sheet /> CSV</DropdownMenuItem>
        <DropdownMenuItem render={<a href={href("pdf")} download />}><FileText /> PDF</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
