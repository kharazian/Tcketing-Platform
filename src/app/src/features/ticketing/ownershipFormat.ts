/** Human display rounds down; API/CSV retain exact milliseconds/seconds. */
export function formatOwnershipDuration(ms: number): string {
  if (ms === 0) return "0m";
  if (ms < 60000) return "<1m";
  const minutes = Math.floor(ms / 60000),
    days = Math.floor(minutes / 1440),
    hours = Math.floor((minutes % 1440) / 60),
    remaining = minutes % 60;
  return [
    days && `${days}d`,
    hours && `${hours}h`,
    remaining && `${remaining}m`,
  ]
    .filter(Boolean)
    .join(" ");
}
