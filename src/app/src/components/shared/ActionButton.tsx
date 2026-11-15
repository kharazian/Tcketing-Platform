import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "../ui/Button";

export interface ActionNotice {
  tone: "success" | "error";
  text: string;
}
export interface ActionButtonProps
  extends Omit<ComponentProps<typeof Button>, "onClick"> {
  onAction: () => unknown | Promise<unknown>;
  pendingLabel?: string;
  successMessage?: string;
  failureMessage?: string;
  onNotice: (notice: ActionNotice | null) => void;
  allowed?: boolean;
  whenDenied?: "hide" | "disable";
}

/** Adapted from UniOps: one in-flight action, including clicks before React rerenders. */
export function ActionButton({
  onAction,
  pendingLabel,
  successMessage,
  failureMessage = "Action failed",
  onNotice,
  allowed = true,
  whenDenied = "hide",
  disabled,
  children,
  ...props
}: ActionButtonProps) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!allowed && whenDenied === "hide") return null;
  const run = async () => {
    if (inFlight.current || disabled || !allowed) return;
    inFlight.current = true;
    setPending(true);
    onNotice(null);
    try {
      await onAction();
      if (mounted.current && successMessage)
        onNotice({ tone: "success", text: successMessage });
    } catch (error) {
      if (mounted.current)
        onNotice({
          tone: "error",
          text: `${failureMessage}: ${error instanceof Error ? error.message : "Please try again."}`,
        });
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  };
  return (
    <Button
      {...props}
      disabled={disabled || pending || !allowed}
      aria-busy={pending || undefined}
      onClick={() => {
        void run();
      }}
    >
      {pending && (
        <Loader2
          aria-hidden
          className="size-4 animate-spin motion-reduce:animate-none"
        />
      )}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
