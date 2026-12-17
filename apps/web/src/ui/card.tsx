// The surface every part of a screen sits on (docs/PLANO.md 4.6; the canvas: the paper, the card's line, 16 pixels of
// radius) and the titles that open it: CardTitle leads with the icon of what the card is, and its head says on the right
// where it stands (`state`, a chip in the state's hue and words, the vocabulary of StateLine) or one short word
// (`aside`); SectionTitle names a group of cards, or a section inside one, with its "i" too.
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { Chip } from "./chip.tsx";
import { cn } from "./cn.ts";
import { InfoHint } from "./info-hint.tsx";
import { hintText } from "./page-header.tsx";
import { STATE_TONE, type StateTone } from "./state-line.tsx";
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
  state,
  hint,
  level = 2,
  children,
}: {
  icon?: ReactNode;
  aside?: ReactNode;
  /** Where the card stands, in a chip of the state's hue ("Assinado", "Com o cliente"). */
  state?: { tone: StateTone; label: string };
  /** What the card is for, behind the "i" beside its title (at most 200 characters, as a page's). */
  hint?: string;
  level?: 2 | 3;
  children: ReactNode;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    // What sits beside the title goes under it, to the right, when both do not fit (a state and its menu on a phone),
    // never over the title.
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <span className="text-primary flex shrink-0 items-center">{icon}</span> : null}
        <Heading className="text-text-primary text-lg font-bold">{children}</Heading>
        {hint ? (
          <InfoHint text={hintText(hint)} openLabel={say("info.open_card")} closeLabel={say("info.close")} />
        ) : null}
      </div>
      {state || aside ? (
        <span className="text-text-muted ml-auto flex shrink-0 items-center gap-2 text-xs">
          {state ? <Chip tone={STATE_TONE[state.tone]}>{state.label}</Chip> : null}
          {aside}
        </span>
      ) : null}
    </div>
  );
}

export function SectionTitle({
  children,
  aside,
  hint,
  as: Heading = "h2",
}: {
  children: ReactNode;
  aside?: ReactNode;
  /** What the section is for, behind the "i" beside its title (at most 200 characters). */
  hint?: string;
  /** A section inside a card is an h3. */
  as?: "h2" | "h3";
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <Heading className={cn("text-text-primary-dark font-extrabold", Heading === "h2" ? "text-xl" : "text-base")}>
          {children}
        </Heading>
        {hint ? (
          <InfoHint text={hintText(hint)} openLabel={say("info.open_section")} closeLabel={say("info.close")} />
        ) : null}
      </div>
      {aside}
    </div>
  );
}
