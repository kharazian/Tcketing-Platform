import type { InputHTMLAttributes } from "react";
export { Button } from "../../../ui/Button";
export { Pagination } from "../../Pagination";
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary ${props.className ?? ""}`}
    />
  );
}
export function SkeletonRow({ cols }: { cols: number }) {
  return (
    <tr aria-hidden="true">
      {Array.from({ length: cols }, (_, i) => (
        <td className="p-3" key={i}>
          <div className="h-5 animate-pulse rounded bg-muted" />
        </td>
      ))}
    </tr>
  );
}
