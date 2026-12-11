"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from "recharts";

// Single-series charts only (one hue: --chart-1), so identity never depends on colour.
// Each chart has a hover tooltip and the page shows the same figures as a table.

const axis = { fontSize: 11, fill: "var(--muted-foreground)" };
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const monthLabel = (m: string) => {
  const d = new Date(`${m}-01T00:00:00Z`);
  return d.getUTCMonth() === 0 ? `${monthFmt.format(d)} ${String(d.getUTCFullYear()).slice(2)}` : monthFmt.format(d);
};

function TooltipBox({ active, payload, label, format, title }: { active?: boolean; payload?: { value: number }[]; label?: string; format: (n: number) => string; title: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-sm">
      <div className="text-muted-foreground">{title(String(label))}</div>
      <div className="font-semibold tabular-nums text-foreground">{format(Number(payload[0].value))}</div>
    </div>
  );
}

export function MonthlyBars({ data, dataKey, format, label }: { data: { month: string; hours: number; spend: number }[]; dataKey: "hours" | "spend"; format: (n: number) => string; label: string }) {
  const longMonth = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <figure aria-label={label} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={axis} axisLine={false} tickLine={false} width={56} tickFormatter={(v: number) => format(v)} allowDecimals={false} />
          <Tooltip cursor={{ fill: "var(--muted)" }} content={<TooltipBox format={format} title={(l) => longMonth.format(new Date(`${l}-01T00:00:00Z`))} />} />
          <Bar dataKey={dataKey} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function HorizontalBars({ data, format, label, max }: { data: { name: string; value: number }[]; format: (n: number) => string; label: string; max?: number }) {
  const height = Math.max(120, data.length * 34 + 16);
  return (
    <figure aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap="30%">
          <XAxis type="number" hide domain={[0, max ?? "auto"]} />
          <YAxis type="category" dataKey="name" tick={axis} axisLine={false} tickLine={false} width={150} />
          <Tooltip cursor={{ fill: "var(--muted)" }} content={<TooltipBox format={format} title={(l) => l} />} />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" formatter={(v: unknown) => format(Number(v))} style={{ fontSize: 11, fill: "var(--foreground)" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Attended / incomplete / absent as one segmented bar, labelled in text (status colours never alone). */
export function AttendanceBar({ counts }: { counts: { attended: number; absent: number; incomplete: number } }) {
  const total = counts.attended + counts.absent + counts.incomplete;
  if (!total) return <p className="text-sm text-muted-foreground">No attendance recorded in this period.</p>;
  const parts = [
    { key: "attended", label: "Attended", n: counts.attended, color: "var(--tone-success)" },
    { key: "incomplete", label: "Incomplete", n: counts.incomplete, color: "var(--tone-warning)" },
    { key: "absent", label: "Absent", n: counts.absent, color: "var(--tone-danger)" },
  ];
  return (
    <div className="grid gap-2">
      <div className="flex h-3 gap-[2px] overflow-hidden rounded" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(", ")}>
        {parts.filter((p) => p.n).map((p) => (
          <span key={p.key} title={`${p.label}: ${p.n}`} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: p.color }} />
            {p.label} <span className="tabular-nums text-muted-foreground">{p.n} ({Math.round((p.n / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
