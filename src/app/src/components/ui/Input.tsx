import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { useDesignTheme } from "../../context/useDesignTheme";
type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  icon?: ReactNode;
  help?: string;
  helperText?: string;
  error?: string;
};
export function Input({
  className,
  label,
  icon,
  help,
  helperText,
  error,
  id,
  ...props
}: InputProps) {
  const generated = useId();
  const inputId = id ?? `input-${generated}`;
  const descriptionId = `${inputId}-description`;
  const description = error ?? help ?? helperText;
  const describedBy =
    [props["aria-describedby"], description ? descriptionId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;
  const { palette, densityClasses } = useDesignTheme();
  return (
    <div className="block">
      {label && (
        <label
          htmlFor={inputId}
          className="mb-2 block text-sm font-bold text-foreground"
        >
          {label}
        </label>
      )}
      <span className="relative block">
        {icon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          >
            {icon}
          </span>
        )}
        <input
          {...props}
          id={inputId}
          aria-describedby={describedBy}
          aria-invalid={error ? true : props["aria-invalid"]}
          className={cn(
            "w-full rounded-xl border bg-card/90 px-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:ring-4 disabled:cursor-not-allowed disabled:opacity-60",
            error ? "border-danger" : "border-border",
            densityClasses.controlHeight,
            palette.primaryRing,
            icon ? "pl-10" : "",
            className,
          )}
        />
      </span>
      {description && (
        <span
          id={descriptionId}
          className={cn(
            "mt-1.5 block text-xs",
            error ? "font-semibold text-danger" : "text-muted-foreground",
          )}
        >
          {description}
        </span>
      )}
    </div>
  );
}
