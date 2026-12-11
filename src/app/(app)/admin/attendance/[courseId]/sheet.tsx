"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, FormError } from "@/components/form-controls";
import { AttendanceBadge } from "@/components/status-badge";
import { useAction } from "@/components/use-action";
import { recordAttendance } from "@/app/actions/records";
import type { Attendance } from "@/lib/types";

type Row = { applicationId: string; name: string; designation: string; recordId: string | null; attendance: Attendance | null; hours: number | null; hasCertificate: boolean };
type Entry = { attendance: Attendance | ""; hours: string };

export function AttendanceSheet({ courseId, fullHours, rows }: { courseId: string; fullHours: number; rows: Row[] }) {
  const { pending, run } = useAction();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>(() => rows.filter((r) => !r.attendance).map((r) => r.applicationId));
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(rows.map((r) => [r.applicationId, { attendance: r.attendance ?? "", hours: r.hours === null ? "" : String(r.hours) }])),
  );
  const [bulk, setBulk] = useState<Attendance>("attended");

  const update = (id: string, patch: Partial<Entry>) => {
    setEntries((e) => ({ ...e, [id]: { ...e[id], ...patch } }));
    setSelected((s) => (s.includes(id) ? s : [...s, id]));
  };
  const applyBulk = () => {
    setEntries((e) => {
      const next = { ...e };
      for (const id of selected) next[id] = { attendance: bulk, hours: bulk === "attended" ? String(fullHours) : bulk === "absent" ? "0" : next[id].hours };
      return next;
    });
  };
  const save = () => {
    setError(null);
    const payload: { application_id: string; attendance: Attendance; actual_hours: number | null }[] = [];
    for (const id of selected) {
      const e = entries[id];
      const name = rows.find((r) => r.applicationId === id)?.name;
      if (!e.attendance) return setError(`Choose attendance for ${name}.`);
      const h = e.hours === "" ? null : Number(e.hours);
      if (h !== null && (Number.isNaN(h) || h < 0 || h > fullHours)) return setError(`Hours for ${name} must be between 0 and ${fullHours}.`);
      if (e.attendance === "incomplete" && (h === null || h >= fullHours)) return setError(`Incomplete attendance for ${name} needs fewer than ${fullHours} hours.`);
      payload.push({ application_id: id, attendance: e.attendance, actual_hours: h });
    }
    run(() => recordAttendance(courseId, payload), { onError: (r) => setError(r.error) });
  };

  const allSelected = selected.length === rows.length;
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <span className="text-sm">{selected.length} selected.</span>
        <label className="sr-only" htmlFor="bulk">Set selected to</label>
        <NativeSelect id="bulk" className="w-40" value={bulk} onChange={(e) => setBulk(e.target.value as Attendance)}>
          <option value="attended">Attended</option>
          <option value="incomplete">Incomplete</option>
          <option value="absent">Absent</option>
        </NativeSelect>
        <Button variant="outline" size="sm" disabled={!selected.length} onClick={applyBulk}>Apply to selected</Button>
        <span className="ml-auto text-xs text-muted-foreground">Attended with no hours entered counts as the full {fullHours} hours.</span>
      </div>
      <div className="relative overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">Participants and attendance</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="w-10 px-3 py-2">
                <input type="checkbox" aria-label="Select all" className="size-4 accent-[var(--primary)]" checked={allSelected} onChange={() => setSelected(allSelected ? [] : rows.map((r) => r.applicationId))} />
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">Participant</th>
              <th scope="col" className="hidden py-2 pr-3 font-medium md:table-cell">Recorded</th>
              <th scope="col" className="py-2 pr-3 font-medium">Attendance</th>
              <th scope="col" className="py-2 pr-3 font-medium">Actual hours</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const e = entries[r.applicationId];
              return (
                <tr key={r.applicationId} className={selected.includes(r.applicationId) ? "bg-accent/30" : undefined}>
                  <td className="px-3 py-2">
                    <input type="checkbox" aria-label={`Select ${r.name}`} className="size-4 accent-[var(--primary)]" checked={selected.includes(r.applicationId)} onChange={(ev) => setSelected((s) => (ev.target.checked ? [...s, r.applicationId] : s.filter((x) => x !== r.applicationId)))} />
                  </td>
                  <td className="py-2 pr-3"><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.designation}</div></td>
                  <td className="hidden py-2 pr-3 md:table-cell">
                    {r.attendance ? (
                      <span className="flex flex-wrap items-center gap-2"><AttendanceBadge value={r.attendance} />{r.recordId && <Link className="text-xs text-primary hover:underline" href={`/admin/records?record=${r.recordId}`}>{r.hasCertificate ? "Record and certificate" : "Record"}</Link>}</span>
                    ) : <span className="text-xs text-muted-foreground">Not yet</span>}
                  </td>
                  <td className="py-2 pr-3">
                    <NativeSelect aria-label={`Attendance for ${r.name}`} className="w-36" value={e.attendance} onChange={(ev) => { const a = ev.target.value as Attendance; update(r.applicationId, { attendance: a, hours: a === "attended" ? String(fullHours) : a === "absent" ? "0" : e.hours }); }}>
                      <option value="">Choose</option>
                      <option value="attended">Attended</option>
                      <option value="incomplete">Incomplete</option>
                      <option value="absent">Absent</option>
                    </NativeSelect>
                  </td>
                  <td className="py-2 pr-3">
                    <Input aria-label={`Actual hours for ${r.name}`} className="w-24" type="number" min={0} max={fullHours} step={0.25} inputMode="decimal" disabled={e.attendance === "absent"} value={e.hours} onChange={(ev) => update(r.applicationId, { hours: ev.target.value })} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button variant="outline" render={<Link href="/admin/attendance" />}>Back</Button>
        <Button disabled={pending || !selected.length} onClick={save}>{pending && <Loader2 className="animate-spin" />} Save attendance for {selected.length}</Button>
      </div>
      <p className="text-right text-xs text-muted-foreground">Changing attendance that is already recorded is allowed here. Use Training records to correct other details with a reason.</p>
    </div>
  );
}
