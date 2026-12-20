import type { TicketPage } from "./types";
import type { RefreshComparison } from "../../components/shared/useRefresh";

/** Describes changes on the current page, without treating a changed total as new visible rows. */
export function compareTicketPages(
  before: TicketPage,
  after: TicketPage,
): RefreshComparison {
  const old = new Map(before.data.items.map((row) => [row.id, row]));
  const present = new Set(after.data.items.map((row) => row.id));
  const highlight = new Set<string>();
  let added = 0,
    updated = 0;
  for (const row of after.data.items) {
    const previous = old.get(row.id);
    if (!previous) {
      added++;
      highlight.add(row.id);
    } else if (JSON.stringify(previous) !== JSON.stringify(row)) {
      updated++;
      highlight.add(row.id);
    }
  }
  const removed = before.data.items.filter(
    (row) => !present.has(row.id),
  ).length;
  const parts = [
    added && `${added} new on this page`,
    updated && `${updated} updated`,
    removed && `${removed} no longer on this page`,
    before.data.total !== after.data.total && `Total: ${after.data.total}`,
    JSON.stringify(before.data.groups) !== JSON.stringify(after.data.groups) &&
      "Group counts updated",
  ].filter(Boolean);
  return { text: parts.length ? parts.join(" · ") : null, highlight };
}
