/** The ticket list's field declaration is shared by validation and the UI.
 * Adapters apply this contract before paging; the UI never supplies SQL. */
export type FilterOp =
  | "eq"
  | "ne"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "in"
  | "not_in"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "is_null"
  | "not_null";
export interface FieldFilter {
  field: string;
  op: FilterOp;
  value: string | string[] | [string | null, string | null] | null;
}
export interface SortKey {
  field: string;
  desc?: boolean;
}
export interface TableQuery {
  sorting?: SortKey[];
  filters?: FieldFilter[];
  group?: SortKey[];
}
export interface FieldMeta {
  name: string;
  label: string;
  type: "text" | "enum" | "datetime";
  values?: string[];
  sortable: boolean;
  groupable: boolean;
  suggestable?: boolean;
  operators: FilterOp[];
}
const textOps: FilterOp[] = [
  "contains",
  "not_contains",
  "eq",
  "ne",
  "starts_with",
  "ends_with",
  "in",
  "not_in",
  "is_null",
  "not_null",
];
const dateOps: FilterOp[] = [
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "between",
  "is_null",
  "not_null",
];
const field = (
  name: string,
  label: string,
  extra: Partial<FieldMeta> = {},
): FieldMeta => ({
  name,
  label,
  type: "text",
  sortable: true,
  groupable: true,
  operators: textOps,
  ...extra,
});
export const ticketFields: FieldMeta[] = [
  field("number", "Ticket"),
  field("subject", "Subject"),
  field("status", "Status", {
    type: "enum",
    values: ["open", "in_progress", "waiting", "resolved", "closed"],
    operators: ["in", "not_in", "eq", "ne"],
  }),
  field("priority", "Priority", {
    type: "enum",
    values: ["low", "normal", "high", "urgent"],
    operators: ["in", "not_in", "eq", "ne"],
  }),
  field("requester", "Requester", { suggestable: true }),
  field("assignee", "Assigned to", { suggestable: true }),
  field("category", "Category", { suggestable: true }),
  ...[
    ["createdAt", "Created"],
    ["updatedAt", "Updated"],
    ["dueAt", "Due date"],
  ].map(([name, label]) =>
    field(name, label, {
      type: "datetime",
      groupable: false,
      operators: dateOps,
    }),
  ),
  field("description", "Description", { sortable: false, groupable: false }),
];
export const MAX_SORT_KEYS = 10,
  MAX_GROUP_KEYS = 3,
  MAX_FILTERS = 20,
  MAX_GROUPS = 1000;
export const operatorLabels: Record<FilterOp, string> = {
  eq: "is",
  ne: "is not",
  contains: "contains",
  not_contains: "does not contain",
  starts_with: "starts with",
  ends_with: "ends with",
  in: "is any of",
  not_in: "is none of",
  gt: "after",
  gte: "on or after",
  lt: "before",
  lte: "on or before",
  between: "between",
  is_null: "is empty",
  not_null: "is not empty",
};
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function validSortKeys(
  value: unknown,
  group = false,
): value is SortKey[] {
  return (
    Array.isArray(value) &&
    value.length <= (group ? MAX_GROUP_KEYS : MAX_SORT_KEYS) &&
    new Set(value.map((v) => (plain(v) ? v.field : null))).size ===
      value.length &&
    value.every(
      (v) =>
        plain(v) &&
        typeof v.field === "string" &&
        (v.desc === undefined || typeof v.desc === "boolean") &&
        ticketFields.some(
          (f) => f.name === v.field && (group ? f.groupable : f.sortable),
        ),
    )
  );
}
function validInstant(value: string): boolean {
  if (
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  )
    return false;
  const date = value.slice(0, 10),
    parsed = new Date(date + "T00:00:00Z");
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}
export function validFilters(value: unknown): value is FieldFilter[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_FILTERS &&
    value.every((filter) => {
      if (!plain(filter)) return false;
      const f = ticketFields.find((f) => f.name === filter.field);
      if (!f || !f.operators.includes(filter.op as FilterOp)) return false;
      if (filter.op === "is_null" || filter.op === "not_null")
        return filter.value === null;
      const validValue = (v: unknown) =>
        typeof v === "string" &&
        v.trim().length > 0 &&
        v.length <= 500 &&
        (!f.values || f.values.includes(v)) &&
        (f.type !== "datetime" || validInstant(v));
      if (filter.op === "between")
        return (
          Array.isArray(filter.value) &&
          filter.value.length === 2 &&
          filter.value.some((v) => v !== null) &&
          filter.value.every((v) => v === null || validValue(v)) &&
          (!filter.value[0] ||
            !filter.value[1] ||
            Date.parse(filter.value[0]) <= Date.parse(filter.value[1]))
        );
      if (["gt", "gte", "lt", "lte"].includes(String(filter.op)))
        return validValue(filter.value);
      return Array.isArray(filter.value)
        ? filter.value.length > 0 &&
            filter.value.length <= 20 &&
            filter.value.every(validValue)
        : validValue(filter.value);
    })
  );
}
export function validTableQuery(value: TableQuery): boolean {
  return (
    (value.sorting === undefined || validSortKeys(value.sorting)) &&
    (value.group === undefined || validSortKeys(value.group, true)) &&
    (value.filters === undefined || validFilters(value.filters))
  );
}
export function effectiveSorting(
  q: TableQuery & { sort: string; descending: boolean },
): SortKey[] {
  return q.sorting ?? [{ field: q.sort, desc: q.descending }];
}
export function setSort(
  q: TableQuery & { sort: string; descending: boolean },
  field: string,
  desc: boolean,
): SortKey[] {
  const current = effectiveSorting(q);
  return current.some((s) => s.field === field)
    ? current.map((s) => (s.field === field ? { field, desc } : s))
    : [...current, { field, desc }];
}
export const setGroup = (
  groups: SortKey[],
  field: string,
  desc: boolean,
): SortKey[] =>
  groups.some((g) => g.field === field)
    ? groups.map((g) => (g.field === field ? { field, desc } : g))
    : groups.length < MAX_GROUP_KEYS
      ? [...groups, { field, desc }]
      : groups;
export const fieldLabel = (field: string) =>
  ticketFields.find((f) => f.name === field)?.label ?? field;
/** Positive values are OR; negative values are NOR. Separate filters are AND.
 * Text comparisons are case insensitive. Date-times compare instants. */
export function matchesFilter(
  row: Record<string, unknown>,
  filter: FieldFilter,
): boolean {
  const raw = row[filter.field],
    empty = raw === null || raw === undefined || raw === "";
  if (filter.op === "is_null") return empty;
  if (filter.op === "not_null") return !empty;
  if (empty) return false;
  const date =
    ticketFields.find((f) => f.name === filter.field)?.type === "datetime";
  const normalize = (v: unknown) =>
    date ? Date.parse(String(v)) : String(v).toLocaleLowerCase("en");
  const actual = normalize(raw);
  if (filter.op === "between") {
    const [low, high] = filter.value as [string | null, string | null];
    return (
      (low === null || actual >= normalize(low)) &&
      (high === null || actual <= normalize(high))
    );
  }
  const negative = ["ne", "not_contains", "not_in"].includes(filter.op);
  const values = Array.isArray(filter.value) ? filter.value : [filter.value];
  const any = values.some((value) => {
    const expected = normalize(value);
    switch (filter.op) {
      case "eq":
      case "ne":
      case "in":
      case "not_in":
        return actual === expected;
      case "contains":
      case "not_contains":
        return String(actual).includes(String(expected));
      case "starts_with":
        return String(actual).startsWith(String(expected));
      case "ends_with":
        return String(actual).endsWith(String(expected));
      case "gt":
        return actual > expected;
      case "gte":
        return actual >= expected;
      case "lt":
        return actual < expected;
      case "lte":
        return actual <= expected;
      default:
        return false;
    }
  });
  return negative ? !any : any;
}
