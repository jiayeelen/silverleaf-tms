import { addDays, todaySG } from "@/lib/format";

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Read ?from=&to= (defaults to the current year) and offer quick presets. */
export function readPeriod(sp: Record<string, string | string[] | undefined>) {
  const today = todaySG();
  const year = today.slice(0, 4);
  let from = isDate(sp.from) ? sp.from : `${year}-01-01`;
  let to = isDate(sp.to) ? sp.to : `${year}-12-31`;
  if (to < from) [from, to] = [to, from];
  const presets = [
    { label: "This year", from: `${year}-01-01`, to: `${year}-12-31` },
    { label: "Last 12 months", from: addDays(today, -365), to: today },
    { label: "Last year", from: `${Number(year) - 1}-01-01`, to: `${Number(year) - 1}-12-31` },
  ];
  return { from, to, presets };
}
