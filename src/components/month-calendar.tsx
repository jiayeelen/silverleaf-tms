"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fmtDate, fmtTime, todaySG } from "@/lib/format";
import type { Tone } from "@/lib/labels";

export interface CalendarEvent {
  id: string;
  title: string;
  start: string; // YYYY-MM-DD
  end: string;
  startTime?: string;
  endTime?: string;
  href: string;
  tone: Tone;
  meta?: string;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

function iso(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
}

/** Month grid on wide screens, agenda list on phones. Keyboard reachable: every event is a link. */
export function MonthCalendar({ events, initialMonth }: { events: CalendarEvent[]; initialMonth?: string }) {
  const today = todaySG();
  const start = initialMonth ?? today;
  const [ym, setYm] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });

  const { cells, monthStart, monthEnd } = useMemo(() => {
    const first = new Date(Date.UTC(ym.y, ym.m, 1));
    const offset = (first.getUTCDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
    const total = Math.ceil((offset + daysInMonth) / 7) * 7;
    const cells = Array.from({ length: total }, (_, i) => iso(ym.y, ym.m, i - offset + 1));
    return { cells, monthStart: iso(ym.y, ym.m, 1), monthEnd: iso(ym.y, ym.m, daysInMonth) };
  }, [ym]);

  const inMonth = events
    .filter((e) => e.start <= monthEnd && e.end >= monthStart)
    .sort((a, b) => a.start.localeCompare(b.start) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const eventsOn = (day: string) => inMonth.filter((e) => e.start <= day && e.end >= day);
  const move = (delta: number) => setYm(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));

  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <h3 className="text-sm font-semibold" aria-live="polite">{monthName.format(new Date(Date.UTC(ym.y, ym.m, 1)))}</h3>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 })}>Today</Button>
          <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft /></Button>
          <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => move(1)}><ChevronRight /></Button>
        </div>
      </div>

      <div className="hidden md:block">
        <div className="grid grid-cols-7 border-b text-xs text-muted-foreground">
          {WEEKDAYS.map((d) => <div key={d} className="px-2 py-1.5">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day) => {
            const list = eventsOn(day);
            const outside = day < monthStart || day > monthEnd;
            return (
              <div key={day} className={cn("min-h-24 border-r border-b p-1 last:border-r-0 [&:nth-child(7n)]:border-r-0", outside && "bg-muted/40")}>
                <div className={cn("mb-1 flex size-6 items-center justify-center rounded-full text-xs tabular-nums", day === today ? "bg-primary font-semibold text-primary-foreground" : outside ? "text-muted-foreground/60" : "text-muted-foreground")}>
                  {Number(day.slice(8))}
                </div>
                <ul className="grid gap-0.5">
                  {list.slice(0, 3).map((e) => (
                    <li key={e.id}>
                      <Link
                        href={e.href}
                        title={`${e.title}${e.meta ? ` · ${e.meta}` : ""}`}
                        className="block truncate rounded border-l-2 border-[var(--t)] bg-[color-mix(in_oklab,var(--t)_9%,transparent)] px-1 py-0.5 text-[11px] leading-tight hover:bg-[color-mix(in_oklab,var(--t)_18%,transparent)] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                        style={{ ["--t" as string]: `var(--tone-${e.tone})` }}
                      >
                        {e.startTime && day === e.start && <span className="tabular-nums text-muted-foreground">{fmtTime(e.startTime)} </span>}
                        {e.title}
                      </Link>
                    </li>
                  ))}
                  {list.length > 3 && <li className="px-1 text-[11px] text-muted-foreground">+{list.length - 3} more</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <ul className="divide-y md:hidden">
        {inMonth.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No training this month.</li>}
        {inMonth.map((e) => (
          <li key={e.id}>
            <Link href={e.href} className="flex gap-3 px-3 py-2.5 hover:bg-muted/40" style={{ ["--t" as string]: `var(--tone-${e.tone})` }}>
              <span className="w-1 shrink-0 rounded bg-[var(--t)]" aria-hidden />
              <span className="grid">
                <span className="text-sm font-medium">{e.title}</span>
                <span className="text-xs text-muted-foreground">
                  {fmtDate(e.start)}{e.end !== e.start ? ` – ${fmtDate(e.end)}` : ""}{e.startTime ? `, ${fmtTime(e.startTime)}–${fmtTime(e.endTime)}` : ""}
                  {e.meta ? ` · ${e.meta}` : ""}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
