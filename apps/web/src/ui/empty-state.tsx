// A view with nothing in it yet (docs/PLANO.md 4.6; the product rule "never a blank screen"): the icon of what would be
// there, why it is empty, and the one next action when there is one. A failed read is never drawn as this.
import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export function EmptyState({
  icon,
  title,
  line,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  line?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-2.5", className)}>
      <span aria-hidden className="text-primary flex">
        {icon}
      </span>
      <p className="text-text-primary text-base font-bold">{title}</p>
      {line ? <p className="text-text-secondary-dark text-sm">{line}</p> : null}
      {action}
    </div>
  );
}
