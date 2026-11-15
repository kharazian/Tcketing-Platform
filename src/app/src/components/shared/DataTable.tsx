// Public component contract; the adapted Sales implementation remains an internal detail.
export { DataTable } from "./sales/primitives/DataTable";
export type {
  ColumnDef,
  DataTableProps,
  Grouping,
  SortValue,
  RowAttrs,
} from "./sales/primitives/DataTable";
export { groupKey as getTableGroupKey } from "./sales/primitives/groupKey";
