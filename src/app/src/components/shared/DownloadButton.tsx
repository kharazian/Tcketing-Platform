import { Download } from "lucide-react";
import { ActionButton, type ActionButtonProps } from "./ActionButton";

export function DownloadButton({
  children,
  pendingLabel = "Exporting…",
  failureMessage = "Export failed",
  variant = "outline",
  ...props
}: ActionButtonProps) {
  return (
    <ActionButton
      {...props}
      variant={variant}
      pendingLabel={pendingLabel}
      failureMessage={failureMessage}
    >
      <Download aria-hidden className="size-4" />
      {children}
    </ActionButton>
  );
}
