import { useEffect, useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ListFilter, Plus, X } from "lucide-react";
import {
  TableIconButton,
  TablePopover,
} from "../../../components/shared/table/TableControls";
import { Button } from "../../../components/ui/Button";
import { ticketingApi } from "../api";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import {
  effectiveSorting,
  fieldLabel,
  operatorLabels,
  priorityLabels,
  statusLabels,
  type FieldMeta,
  type FieldFilter,
  type FilterOp,
  type TicketQuery,
} from "../types";

export function activeTicketFilters(query: TicketQuery): FieldFilter[] {
  return [
    ...(query.status
      ? [{ field: "status", op: "in" as const, value: [query.status] }]
      : []),
    ...(query.priority
      ? [{ field: "priority", op: "in" as const, value: [query.priority] }]
      : []),
    ...(query.filters ?? []),
  ];
}
const control =
  "min-h-9 min-w-0 w-full rounded-md border border-border bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
export function TicketFilters({
  query,
  apply,
  open,
  setOpen,
  fields,
  focusField,
}: {
  query: TicketQuery;
  apply: (values: Partial<TicketQuery>) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  fields: FieldMeta[];
  focusField?: string | null;
}) {
  const filters = activeTicketFilters(query);
  return (
    <TablePopover
      title="Filter tickets"
      open={open}
      onOpenChange={setOpen}
      className="w-[28rem]"
      trigger={
        <TableIconButton label="Filter tickets" className="relative">
          <ListFilter aria-hidden className="size-4" />
          {!!filters.length && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-primary text-[9px] text-primary-foreground"
            >
              {new Set(filters.map((f) => f.field)).size}
            </span>
          )}
        </TableIconButton>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Any value within a field can match. Different fields must all match.
      </p>
      {open && (
        <SearchForm
          fields={fields}
          filters={filters}
          focusField={focusField}
          apply={(filters) => {
            apply({ filters, status: "", priority: "" });
            setOpen(false);
          }}
        />
      )}
    </TablePopover>
  );
}
interface Draft {
  on: boolean;
  op: FilterOp;
  values: string[];
  draft: string;
  low: string;
  high: string;
}
function draftFor(field: FieldMeta, filters: FieldFilter[]): Draft {
  const filter = filters.find((f) => f.field === field.name);
  const op = filter?.op ?? (field.type === "enum" ? "in" : field.operators[0]);
  const raw = filter?.value;
  const values: string[] = Array.isArray(raw)
    ? raw.flatMap((v) => (typeof v === "string" ? [v] : []))
    : typeof raw === "string"
      ? [raw]
      : [];
  return {
    on: !!filter,
    op,
    values: op !== "between" ? values : [],
    draft: "",
    low: op === "between" ? (filter?.value?.[0] ?? "") : "",
    high: op === "between" ? (filter?.value?.[1] ?? "") : "",
  };
}
function SearchForm({
  fields,
  filters,
  focusField,
  apply,
}: {
  fields: FieldMeta[];
  filters: FieldFilter[];
  focusField?: string | null;
  apply: (filters: FieldFilter[]) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      fields.map((f) => [
        f.name,
        {
          ...draftFor(f, filters),
          ...(f.name === focusField ? { on: true } : {}),
        },
      ]),
    ),
  );
  const [error, setError] = useState("");
  const change = (field: string, patch: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [field]: { ...all[field], ...patch } }));
  function submit() {
    const result: FieldFilter[] = [];
    for (const f of fields) {
      const d = drafts[f.name];
      if (!d.on) continue;
      if (d.op === "is_null" || d.op === "not_null") {
        result.push({ field: f.name, op: d.op, value: null });
        continue;
      }
      if (d.op === "between") {
        if (!d.low && !d.high) {
          setError(`Enter at least one boundary for ${f.label}.`);
          return;
        }
        if (d.low && d.high && Date.parse(d.low) > Date.parse(d.high)) {
          setError(`${f.label}: the end must follow the start.`);
          return;
        }
        result.push({
          field: f.name,
          op: d.op,
          value: [d.low || null, d.high || null],
        });
        continue;
      }
      const values = [
        ...new Set([...d.values, ...(d.draft.trim() ? [d.draft.trim()] : [])]),
      ];
      if (!values.length) {
        setError(`Enter a value for ${f.label}, or untick the field.`);
        return;
      }
      if (values.length > 20) {
        setError("Use at most 20 values per field.");
        return;
      }
      result.push({
        field: f.name,
        op: d.op,
        value: ["gt", "gte", "lt", "lte"].includes(d.op) ? values[0] : values,
      });
    }
    apply(result);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="max-h-[min(30rem,55dvh)] divide-y divide-border overflow-y-auto pr-1">
        {fields.map((f) => {
          const d = drafts[f.name];
          return (
            <div key={f.name} className="py-2.5">
              <label className="flex min-h-7 items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  aria-label={`Filter ${f.label}`}
                  checked={d.on}
                  onChange={(e) => change(f.name, { on: e.target.checked })}
                />
                {f.label}
              </label>
              {d.on && (
                <div className="mt-2 grid gap-2 pl-6">
                  <select
                    aria-label={`${f.label}: how to compare`}
                    className={control}
                    value={d.op}
                    onChange={(e) =>
                      change(f.name, { op: e.target.value as FilterOp })
                    }
                  >
                    {f.operators.map((op) => (
                      <option key={op} value={op}>
                        {operatorLabels[op]}
                      </option>
                    ))}
                  </select>
                  <FilterValue
                    field={f}
                    draft={d}
                    change={(patch) => change(f.name, patch)}
                    autoFocus={f.name === focusField}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="py-2 text-xs text-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
        <button
          type="button"
          className="text-xs text-muted-foreground hover:underline"
          onClick={() => {
            setDrafts((all) =>
              Object.fromEntries(
                Object.entries(all).map(([k, v]) => [
                  k,
                  { ...v, on: false, values: [], draft: "", low: "", high: "" },
                ]),
              ),
            );
            setError("");
          }}
        >
          Clear filters
        </button>
        <Button type="submit" size="sm">
          Apply filters
        </Button>
      </div>
    </form>
  );
}
function DateValue({
  label,
  value,
  onChange,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  const local = value
    ? new Date(
        new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000,
      )
        .toISOString()
        .slice(0, 16)
    : "";
  return (
    <input
      type="datetime-local"
      aria-label={label}
      className={control}
      value={local}
      autoFocus={autoFocus}
      onChange={(e) => {
        const value = e.target.value;
        onChange(value ? new Date(value).toISOString() : "");
      }}
    />
  );
}
function FilterValue({
  field: f,
  draft: d,
  change,
  autoFocus,
}: {
  field: FieldMeta;
  draft: Draft;
  change: (patch: Partial<Draft>) => void;
  autoFocus: boolean;
}) {
  const id = useId(),
    keys = useTicketQueryKeys();
  const [search, setSearch] = useState(d.draft);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(d.draft), 200);
    return () => clearTimeout(timer);
  }, [d.draft]);
  const suggestions = useQuery({
    queryKey: [...keys.root, "suggest", f.name, search],
    queryFn: ({ signal }) => ticketingApi.suggest(f.name, search, signal),
    enabled: !!f.suggestable && d.op !== "is_null" && d.op !== "not_null",
    staleTime: 30000,
  });
  if (d.op === "is_null" || d.op === "not_null") return null;
  if (f.type === "enum")
    return (
      <div
        role="group"
        aria-label={`${f.label}: values`}
        className="grid grid-cols-2 gap-2"
      >
        {f.values?.map((v) => (
          <label key={v} className="flex min-h-8 items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={d.values.includes(v)}
              onChange={(e) =>
                change({
                  values: e.target.checked
                    ? [...d.values, v]
                    : d.values.filter((x) => x !== v),
                })
              }
            />
            {(f.name === "status" ? statusLabels : priorityLabels)[v] ?? v}
          </label>
        ))}
      </div>
    );
  if (f.type === "datetime")
    return (
      <>
        <p className="text-[10px] text-muted-foreground">
          Times use your device time zone.
        </p>
        {d.op === "between" ? (
          <div className="grid gap-2">
            <DateValue
              label={`${f.label}: from`}
              value={d.low}
              onChange={(low) => change({ low })}
              autoFocus={autoFocus}
            />
            <DateValue
              label={`${f.label}: to`}
              value={d.high}
              onChange={(high) => change({ high })}
            />
          </div>
        ) : ["gt", "gte", "lt", "lte"].includes(d.op) ? (
          <DateValue
            label={`${f.label}: value`}
            value={d.values[0] ?? ""}
            onChange={(value) => change({ values: value ? [value] : [] })}
            autoFocus={autoFocus}
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-1">
              {d.values.map((value) => (
                <span
                  key={value}
                  className="inline-flex max-w-full items-center gap-1 rounded bg-muted p-1 text-[10px]"
                >
                  <span className="truncate">{value}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.label} value ${value}`}
                    onClick={() =>
                      change({ values: d.values.filter((v) => v !== value) })
                    }
                  >
                    <X aria-hidden className="size-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex min-w-0 gap-1">
              <DateValue
                label={`${f.label}: value`}
                value={d.draft}
                onChange={(draft) => change({ draft })}
                autoFocus={autoFocus}
              />
              <button
                type="button"
                aria-label={`Add ${f.label} value`}
                className="rounded-md border border-border px-2 hover:bg-muted"
                onClick={() => {
                  if (d.draft)
                    change({
                      values: [...new Set([...d.values, d.draft])],
                      draft: "",
                    });
                }}
              >
                <Plus aria-hidden className="size-4" />
              </button>
            </div>
          </>
        )}
      </>
    );
  const add = () => {
    const value = d.draft.trim();
    if (value)
      change({ values: [...new Set([...d.values, value])], draft: "" });
  };
  return (
    <>
      <div className="flex flex-wrap gap-1">
        {d.values.map((v) => (
          <span
            key={v}
            className="inline-flex max-w-full items-center gap-1 rounded bg-muted px-2 py-1 text-xs"
          >
            <span className="truncate">{v}</span>
            <button
              type="button"
              aria-label={`Remove ${f.label} value ${v}`}
              onClick={() =>
                change({ values: d.values.filter((x) => x !== v) })
              }
            >
              <X aria-hidden className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex min-w-0 gap-1">
        <input
          aria-label={`${f.label}: value`}
          className={control}
          placeholder={f.suggestable ? "Type or choose…" : "Enter a value…"}
          maxLength={500}
          value={d.draft}
          list={f.suggestable ? id : undefined}
          autoFocus={autoFocus}
          onChange={(e) => change({ draft: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          aria-label={`Add ${f.label} value`}
          className="rounded-md border border-border px-2 hover:bg-muted"
          onClick={add}
        >
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
      {f.suggestable && (
        <datalist id={id}>
          {suggestions.data?.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
      )}
      {suggestions.isError && (
        <p className="text-[10px] text-muted-foreground">
          Suggestions unavailable; you can type a value.
        </p>
      )}
    </>
  );
}
function Chip({
  children,
  remove,
  onClick,
  onRemove,
}: {
  children: ReactNode;
  remove: string;
  onClick?: () => void;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-card text-[11px] text-muted-foreground">
      {onClick ? (
        <button
          type="button"
          className="flex min-w-0 items-center gap-1 px-2 py-1 hover:text-foreground"
          onClick={onClick}
        >
          {children}
        </button>
      ) : (
        <span className="truncate px-2 py-1">{children}</span>
      )}
      <button
        type="button"
        aria-label={remove}
        className="mr-1 rounded p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
        onClick={onRemove}
      >
        <X aria-hidden className="size-3" />
      </button>
    </span>
  );
}
export function TicketChips({
  query,
  patch,
  onFilter,
}: {
  query: TicketQuery;
  patch: (q: Partial<TicketQuery>) => void;
  onFilter: (field?: string) => void;
}) {
  const sorting = effectiveSorting(query),
    groups = query.group ?? [],
    filters = activeTicketFilters(query);
  return (
    <div
      role="group"
      aria-label="Active sort, grouping and search"
      className="grid min-w-0 gap-1.5 text-xs"
    >
      {!!sorting.length && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 text-[10px] font-semibold uppercase text-muted-foreground">
            Sorting
          </span>
          {sorting.map((s, i) => {
            const Direction = s.desc ? ArrowDown : ArrowUp;
            return (
              <Chip
                key={s.field}
                remove={`Remove sort by ${fieldLabel(s.field)}`}
                onRemove={() =>
                  patch({ sorting: sorting.filter((x) => x.field !== s.field) })
                }
                onClick={() =>
                  patch({
                    sorting: sorting.map((x) =>
                      x.field === s.field ? { ...x, desc: !x.desc } : x,
                    ),
                  })
                }
              >
                {sorting.length > 1 && (
                  <span className="opacity-50">{i + 1}.</span>
                )}
                {fieldLabel(s.field)}
                <Direction
                  aria-label={s.desc ? "descending" : "ascending"}
                  className="size-3"
                />
              </Chip>
            );
          })}
        </div>
      )}
      {!!groups.length && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 text-[10px] font-semibold uppercase text-muted-foreground">
            Grouping
          </span>
          {groups.map((g) => {
            const Direction = g.desc ? ArrowDown : ArrowUp;
            return (
              <Chip
                key={g.field}
                remove={`Remove grouping by ${fieldLabel(g.field)}`}
                onRemove={() =>
                  patch({ group: groups.filter((x) => x.field !== g.field) })
                }
                onClick={() =>
                  patch({
                    group: groups.map((x) =>
                      x.field === g.field ? { ...x, desc: !x.desc } : x,
                    ),
                  })
                }
              >
                {fieldLabel(g.field)}
                <Direction
                  aria-label={g.desc ? "descending" : "ascending"}
                  className="size-3"
                />
              </Chip>
            );
          })}
        </div>
      )}
      {(!!query.search || !!filters.length) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 text-[10px] font-semibold uppercase text-muted-foreground">
            Search
          </span>
          {query.search && (
            <Chip
              remove="Remove search filter"
              onRemove={() => patch({ search: "" })}
            >
              Any field contains “{query.search}”
            </Chip>
          )}
          {filters.map((f, i) => (
            <Chip
              key={i}
              remove={`Remove ${fieldLabel(f.field)} filter ${i + 1}`}
              onClick={() => onFilter(f.field)}
              onRemove={() =>
                patch({
                  filters: filters.filter((_, index) => index !== i),
                  status: "",
                  priority: "",
                })
              }
            >
              {fieldLabel(f.field)} {operatorLabels[f.op]}{" "}
              {Array.isArray(f.value)
                ? f.value
                    .map((v) => v ?? "…")
                    .join(f.op === "between" ? " – " : " / ")
                : (f.value ?? "")}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
