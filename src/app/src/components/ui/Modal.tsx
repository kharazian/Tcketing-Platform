import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/cn";
import { useDesignTheme } from "../../context/useDesignTheme";
import { Button } from "./Button";
// Preserve the shared OBP API while providing focus trapping, Escape and focus restoration.
export function Modal({
  open,
  title,
  description,
  children,
  footer,
  panelClassName,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  panelClassName?: string;
  onClose: () => void;
}) {
  const { densityClasses } = useDesignTheme();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/35 backdrop-blur-sm" />
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center overflow-y-auto p-3 sm:p-6">
          <Dialog.Content
            {...(!description ? { "aria-describedby": undefined } : {})}
            className={cn(
              "surface pointer-events-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden text-foreground outline-none",
              panelClassName,
            )}
          >
            <div
              className={cn(
                "flex shrink-0 items-start justify-between gap-4 border-b border-border",
                densityClasses.cardPadding,
              )}
            >
              <div className="min-w-0">
                <Dialog.Title className="text-xl font-bold">
                  {title}
                </Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-1 text-sm leading-6 text-muted-foreground">
                    {description}
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  aria-label="Close modal"
                >
                  <X aria-hidden="true" className="size-5" />
                </Button>
              </Dialog.Close>
            </div>
            <div
              className={cn(
                "min-h-0 min-w-0 overflow-y-auto",
                densityClasses.cardPadding,
              )}
            >
              {children}
            </div>
            {footer ? (
              <div
                className={cn(
                  "flex shrink-0 flex-wrap justify-end gap-2 border-t border-border",
                  densityClasses.cardPadding,
                )}
              >
                {footer}
              </div>
            ) : null}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
