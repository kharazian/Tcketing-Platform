import { Database, FlaskConical, LockKeyhole } from "lucide-react";
import type { SourceDescriptor } from "../types";
export function SourceNotice({ source }: { source?: SourceDescriptor }) {
  if (!source) return null;
  const Icon = source.isDemo ? FlaskConical : Database;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary-soft p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <p className="font-bold">
            {source.isDemo ? "Demonstration data" : source.label}
          </p>
          <p className="mt-1 text-muted-foreground">
            {source.isDemo
              ? "The legacy database is not connected. All ticket records shown are sample data."
              : "Records are read from the configured source."}
          </p>
        </div>
      </div>
      <span className="flex shrink-0 items-center gap-2 text-xs font-bold">
        <LockKeyhole className="size-4" />
        Read-only source
      </span>
    </div>
  );
}
