import { cn } from "../../lib/cn";
import { tableControlClass } from "./table/TableControls";
import { Download } from "lucide-react";
import { ActionButton, type ActionButtonProps } from "./ActionButton";

export function DownloadButton({
  children,
  pendingLabel = "Exporting…",
  failureMessage = "Export failed",
  variant = "outline",
  compact = false,
  className,
  ...props
}: ActionButtonProps & { compact?: boolean }) {
  return (
    <ActionButton
      {...props}
      variant={compact ? "ghost" : variant}
      size={compact ? "icon" : props.size}
      aria-label={compact ? "Export CSV" : props["aria-label"]}
      className={cn(
        compact && tableControlClass,
        compact && "group size-9 rounded-md",
        className,
      )}
      pendingLabel={compact ? undefined : pendingLabel}
      failureMessage={failureMessage}
    >
      <Download
        aria-hidden
        className={cn("size-4", compact && "group-aria-busy:hidden")}
      />
      {compact ? <span className="sr-only">{children}</span> : children}
    </ActionButton>
  );
}
