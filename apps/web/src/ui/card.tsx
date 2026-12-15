// The surface every part of a screen sits on (docs/PLANO.md 4.6; the canvas: the paper, the card's line, 16 pixels of
// radius) and the titles that open it: CardTitle leads with the icon of what the card is, and its head may carry one
// short word on the right (where it stands); SectionTitle names a group of cards.
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cn } from "./cn.ts";
import { InfoHint } from "./info-hint.tsx";
import { HINT_LIMIT } from "./page-header.tsx";
import { say } from "./words.ts";

type CardProps<T extends ElementType> = { as?: T; className?: string; children: ReactNode } & Omit<
  ComponentPropsWithoutRef<T>,
  "as" | "className" | "children"
>;

export function Card<T extends ElementType = "section">({ as, className, children, ...props }: CardProps<T>) {
  const Tag: ElementType = as ?? "section";
  return (
    <Tag
      className={cn("border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6", className)}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardTitle({
  icon,
  aside,
  hint,
  level = 2,
  children,
}: {
  icon?: ReactNode;
  aside?: ReactNode;
  /** What the card is for, behind the "i" beside its title (at most 200 characters, as a page's). */
  hint?: string;
  level?: 2 | 3;
  children: ReactNode;
}) {
  if (hint && hint.length > HINT_LIMIT) throw new Error("hint_too_long");
  const Heading = level === 2 ? "h2" : "h3";
  return (
    // What sits beside the title goes under it, to the right, when both do not fit (a state and its menu on a phone),
    // never over the title.
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <span className="text-primary flex shrink-0 items-center">{icon}</span> : null}
        <Heading className="text-text-primary text-lg font-bold">{children}</Heading>
        {hint ? <InfoHint text={hint} openLabel={say("info.open_card")} closeLabel={say("info.close")} /> : null}
      </div>
      {aside ? <span className="text-text-muted ml-auto shrink-0 text-xs">{aside}</span> : null}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h2 className="text-text-primary-dark text-xl font-extrabold">{children}</h2>
      {aside}
    </div>
  );
}
