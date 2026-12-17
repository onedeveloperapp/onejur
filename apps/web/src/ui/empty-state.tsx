// A view with nothing in it yet (docs/PLANO.md 4.6; the product rule "never a blank screen"): what would be there, why
// it is empty, and the one next action when there is one. A failed read is never drawn as this.
//
// A section with nothing in it takes a drawing of the set (`illustration`, ui/illustrations.tsx; the owner's yes of
// 2026-12-17): above the words, centred, in a card or a column; beside them in a short band across a wide region
// (`layout="row"`, a board with no card, a card of goals with none). The next action beside a drawing is outlined, as
// the drawing already draws the eye. A state of permission, of a closed door or of a done act keeps its `icon`.
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { type Drawing, Illustration } from "./illustrations.tsx";

type Picture = { icon: ReactNode; illustration?: undefined } | { illustration: Drawing; icon?: undefined };

export function EmptyState({
  icon,
  illustration,
  layout = "column",
  title,
  line,
  action,
  className,
}: Picture & {
  /** With a drawing: above the words (a card, a column) or beside them (a short band across the page). */
  layout?: "column" | "row";
  title: string;
  line?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  if (illustration) {
    // A band: the drawing beside the words from the phone's width up, and above them, all to the left, on a phone.
    if (layout === "row") {
      return (
        <div className={cn("flex flex-col items-start gap-4 sm:flex-row sm:items-center", className)}>
          <Illustration name={illustration} size={96} />
          <div className="flex min-w-0 flex-col gap-1.5 sm:flex-1">
            <p className="text-text-primary text-base font-bold">{title}</p>
            {line ? <p className="text-text-secondary-dark max-w-md text-sm">{line}</p> : null}
          </div>
          {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      );
    }
    return (
      <div className={cn("flex flex-col items-center gap-2.5 py-1 text-center", className)}>
        <Illustration name={illustration} />
        <p className="text-text-primary mt-1 text-base font-bold">{title}</p>
        {line ? <p className="text-text-secondary-dark max-w-sm text-sm">{line}</p> : null}
        {action ? <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
      </div>
    );
  }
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
