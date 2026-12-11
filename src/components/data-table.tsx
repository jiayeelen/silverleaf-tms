"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/form-controls";
import { EmptyState } from "@/components/page-header";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sort?: (row: T) => string | number | null;
  className?: string;
  /** Hide on narrow screens; the first column always shows. */
  hideBelow?: "sm" | "md" | "lg";
  align?: "right";
}
export interface Filter<T> {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  match: (row: T, value: string) => boolean;
}

const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell" };

/** Searchable, filterable, sortable, paginated table. Works entirely on the rows it is given. */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  search,
  searchPlaceholder = "Search",
  filters = [],
  initialSort,
  pageSize = 15,
  empty,
  toolbar,
  selectable,
  selected,
  onSelectedChange,
  caption,
  initialQuery,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  search?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: Filter<T>[];
  initialSort?: { key: string; dir: "asc" | "desc" };
  pageSize?: number;
  empty?: { title: string; body?: string };
  toolbar?: React.ReactNode;
  selectable?: (row: T) => boolean;
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
  caption: string;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery ?? "");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = rows.filter((r) => (!q || !search ? true : search(r).toLowerCase().includes(q)));
    for (const f of filters) {
      const v = filterValues[f.key];
      if (v) out = out.filter((r) => f.match(r, v));
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col?.sort) {
        const get = col.sort;
        out = [...out].sort((a, b) => {
          const x = get(a);
          const y = get(b);
          if (x === y) return 0;
          if (x === null) return 1;
          if (y === null) return -1;
          const r = x < y ? -1 : 1;
          return sort.dir === "asc" ? r : -r;
        });
      }
    }
    return out;
  }, [rows, query, search, filters, filterValues, sort, columns]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * pageSize, current * pageSize + pageSize);
  const selectableVisible = selectable ? visible.filter(selectable) : [];
  const allChecked = selectableVisible.length > 0 && selectableVisible.every((r) => selected?.includes(rowKey(r)));

  return (
    <div className="grid gap-3">
      {(search || filters.length > 0 || toolbar) && (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          {search && (
            <div className="relative lg:w-72">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                className="pl-8"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
              />
            </div>
          )}
          {filters.map((f) => (
            <NativeSelect
              key={f.key}
              aria-label={f.label}
              className="lg:w-48"
              value={filterValues[f.key] ?? ""}
              onChange={(e) => {
                setFilterValues((v) => ({ ...v, [f.key]: e.target.value }));
                setPage(0);
              }}
            >
              <option value="">{f.label}: all</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </NativeSelect>
          ))}
          {toolbar && <div className="flex flex-wrap items-center gap-2 lg:ml-auto">{toolbar}</div>}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState title={rows.length === 0 ? (empty?.title ?? "Nothing here yet") : "No matches"}>
          {rows.length === 0 ? empty?.body : "Try a different search or clear the filters."}
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                {selectable && (
                  <th scope="col" className="w-10 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      className="size-4 accent-[var(--primary)]"
                      checked={allChecked}
                      onChange={(e) => {
                        const ids = selectableVisible.map(rowKey);
                        const rest = (selected ?? []).filter((id) => !ids.includes(id));
                        onSelectedChange?.(e.target.checked ? [...rest, ...ids] : rest);
                      }}
                    />
                  </th>
                )}
                {columns.map((c, i) => (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("px-3 py-2 font-medium whitespace-nowrap", i > 0 && c.hideBelow && HIDE[c.hideBelow], c.align === "right" && "text-right", c.className)}
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                        onClick={() => setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === "asc" ? "desc" : "asc" }))}
                      >
                        {c.header}
                        {sort?.key === c.key && (sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible.map((r) => {
                const id = rowKey(r);
                const canSelect = selectable?.(r);
                return (
                  <tr key={id} className="align-top hover:bg-muted/30">
                    {selectable && (
                      <td className="px-3 py-2.5">
                        {canSelect && (
                          <input
                            type="checkbox"
                            aria-label="Select row"
                            className="size-4 accent-[var(--primary)]"
                            checked={selected?.includes(id) ?? false}
                            onChange={(e) =>
                              onSelectedChange?.(e.target.checked ? [...(selected ?? []), id] : (selected ?? []).filter((x) => x !== id))
                            }
                          />
                        )}
                      </td>
                    )}
                    {columns.map((c, i) => (
                      <td key={c.key} className={cn("px-3 py-2.5", i > 0 && c.hideBelow && HIDE[c.hideBelow], c.align === "right" && "text-right tabular-nums", c.className)}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {current * pageSize + 1}–{Math.min(filtered.length, (current + 1) * pageSize)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>
              <ChevronLeft />
            </Button>
            <span className="px-2">Page {current + 1} of {pages}</span>
            <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
      {filtered.length > 0 && filtered.length <= pageSize && (
        <p className="text-xs text-muted-foreground">{filtered.length} {filtered.length === 1 ? "row" : "rows"}</p>
      )}
    </div>
  );
}
