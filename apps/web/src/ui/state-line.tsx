// What the product is doing right now (D2, approved: the line says the progress and does not hold the screen). The dot
// pulses while the work runs; what does not touch the same thing stays free, so this is never a layer or a lock.
import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export function StateLine({
  doing,
  progress,
  aside,
  className,
}: {
  doing: string;
  progress?: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={cn("bg-primary-tint flex items-start gap-3 rounded-md px-3.5 py-3", className)}>
      {/* The dot stays beside the first line of the words when a phone wraps them. */}
      <span aria-hidden className="bg-primary mt-1.5 size-2.5 shrink-0 animate-pulse rounded-full" />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-text-primary-dark text-base font-semibold">{doing}</span>
        {progress ? <span className="text-text-muted text-sm">{progress}</span> : null}
        {aside ? <span className="text-text-muted ml-auto text-xs">{aside}</span> : null}
      </span>
    </div>
  );
}
