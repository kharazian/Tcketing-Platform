import { LockKeyhole } from "lucide-react";
import type { SourceDescriptor } from "../types";
/** Show operational capability, without a banner about the fixture provider. */
export function SourceNotice({
  source,
  compact = false,
}: {
  source?: SourceDescriptor;
  compact?: boolean;
}) {
  if (!source || source.canWrite) return null;
  return (
    <span
      title="Source tickets are read-only. Internal comments are saved in this application."
      className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-[11px] text-muted-foreground"
    >
      <LockKeyhole aria-hidden className="size-3" />
      {compact ? "Read-only" : "Read-only source"}
    </span>
  );
}
