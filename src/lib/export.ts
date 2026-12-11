import "server-only";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtDate } from "@/lib/format";

export type ColType = "text" | "number" | "money" | "date" | "percent" | "hours";
export interface ReportColumn<T> {
  header: string;
  type?: ColType;
  value: (row: T) => string | number | null | undefined;
  width?: number;
}
export interface Report<T = Record<string, unknown>> {
  filename: string;
  title: string;
  subtitle: string;
  columns: ReportColumn<T>[];
  rows: T[];
  /** Optional headline figures printed above the table (PDF) or as a sheet (Excel). */
  summary?: [string, string][];
}

const money = new Intl.NumberFormat("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function display(v: unknown, type: ColType = "text"): string {
  if (v === null || v === undefined || v === "") return "";
  switch (type) {
    case "money":
      return `S$${money.format(Number(v))}`;
    case "date":
      return fmtDate(String(v));
    case "percent":
      return `${Number(v).toFixed(1)}%`;
    case "hours":
      return `${Number(v)}`;
    case "number":
      return String(Number(v));
    default:
      return String(v);
  }
}

/** Neutralise spreadsheet formula injection: a cell must never start with = + - @ tab or CR. */
function safeText(s: string) {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function toCSV<T>(r: Report<T>): Buffer {
  const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
  const lines = [r.columns.map((c) => esc(c.header)).join(",")];
  for (const row of r.rows) {
    lines.push(
      r.columns
        .map((c) => {
          const v = c.value(row);
          if (v === null || v === undefined) return "";
          if (c.type === "money" || c.type === "number" || c.type === "hours" || c.type === "percent") return String(Number(v));
          return esc(safeText(String(v)));
        })
        .join(","),
    );
  }
  return Buffer.from(`﻿${lines.join("\r\n")}\r\n`, "utf8");
}

export async function toXLSX<T>(r: Report<T>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Training Management System";
  wb.created = new Date();
  const ws = wb.addWorksheet(r.title.slice(0, 31), { views: [{ state: "frozen", ySplit: 4 }] });
  ws.addRow([r.title]).font = { bold: true, size: 14 };
  ws.addRow([r.subtitle]).font = { color: { argb: "FF5B6670" } };
  ws.addRow([]);
  const header = ws.addRow(r.columns.map((c) => c.header));
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F5D8C" } };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  for (const row of r.rows) {
    ws.addRow(
      r.columns.map((c) => {
        const v = c.value(row);
        if (v === null || v === undefined || v === "") return null;
        if (c.type === "date") return new Date(`${String(v).slice(0, 10)}T00:00:00Z`);
        if (c.type === "money" || c.type === "number" || c.type === "hours") return Number(v);
        if (c.type === "percent") return Number(v) / 100;
        return safeText(String(v));
      }),
    );
  }
  r.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? (c.type && c.type !== "text" ? 14 : 28);
    if (c.type === "money") col.numFmt = '"S$"#,##0.00';
    if (c.type === "date") col.numFmt = "d mmm yyyy";
    if (c.type === "percent") col.numFmt = "0.0%";
    if (c.type === "hours") col.numFmt = "0.##";
  });
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: r.columns.length } };
  if (r.summary?.length) {
    const s = wb.addWorksheet("Summary");
    s.addRow([r.title]).font = { bold: true, size: 14 };
    s.addRow([r.subtitle]);
    s.addRow([]);
    for (const [k, v] of r.summary) s.addRow([k, v]);
    s.getColumn(1).width = 36;
    s.getColumn(2).width = 24;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPDF<T>(r: Report<T>): Buffer {
  const doc = new jsPDF({ orientation: r.columns.length > 6 ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(23, 33, 43);
  doc.text(r.title, 40, 48);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(91, 102, 112);
  doc.text(r.subtitle, 40, 64);
  let y = 80;
  if (r.summary?.length) {
    autoTable(doc, {
      startY: y,
      body: r.summary,
      theme: "plain",
      styles: { fontSize: 9, cellPadding: 2 },
      columnStyles: { 0: { textColor: [91, 102, 112], cellWidth: 200 }, 1: { fontStyle: "bold" } },
      margin: { left: 40, right: 40 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  }
  autoTable(doc, {
    startY: y,
    head: [r.columns.map((c) => c.header)],
    body: r.rows.map((row) => r.columns.map((c) => display(c.value(row), c.type))),
    styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
    headStyles: { fillColor: [31, 93, 140], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [244, 246, 248] },
    columnStyles: Object.fromEntries(r.columns.map((c, i) => [i, c.type && c.type !== "text" && c.type !== "date" ? { halign: "right" as const } : {}])),
    margin: { left: 40, right: 40, bottom: 40 },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Confidential · ${r.title} · page ${page}`, width - 40, doc.internal.pageSize.getHeight() - 20, { align: "right" });
    },
  });
  if (!r.rows.length) doc.text("No data for this selection.", 40, y + 40);
  return Buffer.from(doc.output("arraybuffer"));
}
