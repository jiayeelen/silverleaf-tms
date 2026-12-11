"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

/** Label + control + hint + error, wired up with ids for screen readers. */
export function Field({
  label,
  error,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string; required?: boolean }) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id} className="text-sm">
        {label}
        {required && <span className="text-[var(--tone-danger)]" aria-hidden> *</span>}
      </Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, required })}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-medium text-[var(--tone-danger)]">{error}</p>}
    </div>
  );
}

export const selectClass =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground";

export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(selectClass, className)} {...props} />;
}

/** Multi-select as a list of checkboxes (target departments, job roles). */
export function CheckboxList({
  name,
  options,
  value,
  onChange,
  emptyLabel,
}: {
  name: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (v: string[]) => void;
  emptyLabel?: string;
}) {
  return (
    <fieldset className="max-h-44 overflow-auto rounded-lg border p-2">
      <legend className="sr-only">{name}</legend>
      {emptyLabel && <p className="px-1 pb-1 text-xs text-muted-foreground">{value.length === 0 ? emptyLabel : `${value.length} selected`}</p>}
      <div className="grid gap-1 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={value.includes(o.value)}
              onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-[color-mix(in_oklab,var(--tone-danger)_35%,transparent)] bg-[color-mix(in_oklab,var(--tone-danger)_8%,transparent)] px-3 py-2 text-sm text-[var(--tone-danger)]">
      {message}
    </p>
  );
}
