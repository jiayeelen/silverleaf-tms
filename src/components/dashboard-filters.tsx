"use client";
import { useRouter, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/form-controls";

/** Date range + department filter, kept in the URL so views can be shared and exported. */
export function DashboardFilters({
  from,
  to,
  department,
  departments,
  presets,
}: {
  from: string;
  to: string;
  department?: string;
  departments?: { id: string; name: string }[];
  presets: { label: string; from: string; to: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const [d, setD] = useState(department ?? "");
  const [error, setError] = useState<string | null>(null);

  const apply = (nf = f, nt = t, nd = d) => {
    if (!nf || !nt || nt < nf) {
      setError("The end date must be on or after the start date.");
      return;
    }
    setError(null);
    const q = new URLSearchParams({ from: nf, to: nt });
    if (nd) q.set("department", nd);
    start(() => router.push(`${pathname}?${q.toString()}`));
  };

  return (
    <form
      className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor="from" className="text-xs">From</Label>
        <Input id="from" type="date" value={f} onChange={(e) => setF(e.target.value)} className="w-40" />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="to" className="text-xs">To</Label>
        <Input id="to" type="date" value={t} onChange={(e) => setT(e.target.value)} className="w-40" />
      </div>
      {departments && (
        <div className="grid gap-1">
          <Label htmlFor="dept" className="text-xs">Department</Label>
          <NativeSelect id="dept" value={d} onChange={(e) => setD(e.target.value)} className="w-52">
            <option value="">All departments</option>
            {departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </NativeSelect>
        </div>
      )}
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Apply</Button>
      <div className="flex flex-wrap gap-1">
        {presets.map((p) => (
          <Button key={p.label} type="button" size="sm" variant="ghost" onClick={() => { setF(p.from); setT(p.to); apply(p.from, p.to); }}>
            {p.label}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="w-full text-xs text-[var(--tone-danger)]">{error}</p>}
    </form>
  );
}
