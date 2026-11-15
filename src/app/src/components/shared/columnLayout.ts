export interface ColumnLayout {
  order: string[];
  hidden: string[];
}
export function moveColumnBefore(
  order: string[],
  id: string,
  beforeId: string | null,
): string[] {
  if (
    !order.includes(id) ||
    beforeId === id ||
    (beforeId !== null && !order.includes(beforeId))
  )
    return order;
  const next = order.filter((column) => column !== id);
  const index = beforeId === null ? next.length : next.indexOf(beforeId);
  next.splice(index, 0, id);
  return next;
}
