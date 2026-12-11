// Formatting for Singapore: SGD, Asia/Singapore time, dates like "11 Dec 2026".
const TZ = "Asia/Singapore";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateShortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ,
});
const money = new Intl.NumberFormat("en-SG", { style: "currency", currency: "SGD", minimumFractionDigits: 2 });
const moneyRound = new Intl.NumberFormat("en-SG", { style: "currency", currency: "SGD", maximumFractionDigits: 0 });

/** "YYYY-MM-DD" (a calendar date, no time zone) -> "11 Dec 2026" */
export function fmtDate(d: string | null | undefined) {
  if (!d) return "–";
  return dateFmt.format(new Date(`${d.slice(0, 10)}T00:00:00Z`));
}
export function fmtDateShort(d: string | null | undefined) {
  if (!d) return "–";
  return dateShortFmt.format(new Date(`${d.slice(0, 10)}T00:00:00Z`));
}
/** ISO timestamp -> "11 Dec 2026, 14:05" in Singapore time */
export function fmtDateTime(ts: string | null | undefined) {
  if (!ts) return "–";
  return dateTimeFmt.format(new Date(ts));
}
export function fmtTime(t: string | null | undefined) {
  return t ? t.slice(0, 5) : "–";
}
export function fmtMoney(n: number | string | null | undefined, round = false) {
  const v = Number(n ?? 0);
  return (round ? moneyRound : money).format(v);
}
export function fmtHours(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return `${Number.isInteger(v) ? v : v.toFixed(1)} h`;
}
export function fmtPercent(n: number | string | null | undefined) {
  if (n === null || n === undefined) return "–";
  return `${Number(n).toFixed(Number(n) % 1 === 0 ? 0 : 1)}%`;
}

/** Today's date in Singapore as "YYYY-MM-DD" */
export function todaySG() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export function addDays(d: string, days: number) {
  const dt = new Date(`${d}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
export function dateRange(start: string, end: string) {
  return start === end ? fmtDate(start) : `${fmtDateShort(start)} – ${fmtDate(end)}`;
}
