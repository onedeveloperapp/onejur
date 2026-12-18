// A number at a glance (docs/PLANO.md 4.6; the canvas's "Prazos desta semana"): the title, the number and one line
// under it. A card that counts a list opens that list, so its link goes where the number came from. A number not
// counted yet (`pending`) is no number: a quiet bar holds its place and the reason is said in a line of text, never in
// the number's size ("Nada medido" drawn as a value read as one, the product rule "a number that is not counted yet is
// not a zero"). A card may lead with the icon of what it counts, as a CardTitle does, and draw beside its number what
// the number is a share of (a Ring), so a part of a whole reads at a glance (the owner, 2026-12-18: what can be drawn
// is drawn). Cards side by side may share their rows (`sharedRows`), so a title that wraps keeps every number of the
// row at one height.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "./cn.ts";

export function NumberCard({
  title,
  icon,
  value,
  visual,
  pending,
  line,
  href,
  sharedRows,
  className,
}: {
  title: string;
  /** The icon of what the card counts, before its title. */
  icon?: ReactNode;
  value?: number | string;
  /** A drawing of the number beside it (a Ring of the share it is); never with `pending`. */
  visual?: ReactNode;
  /** Why there is no number yet ("Até a sentença, com 5 processos julgados"): said in place of the number. */
  pending?: string;
  line?: ReactNode;
  href?: string;
  /**
   * In a grid of cards, the title, the number and the line take three rows the row's other cards share (a CSS
   * subgrid), so a title on two lines never sets its number lower than its neighbours'. Inline, so the stylesheet of
   * every page does not grow.
   */
  sharedRows?: boolean;
  className?: string;
}) {
  // An amount of money, or any long value, never breaks across lines: it steps down to the width its card has, every
  // amount by the same steps, so a row of amounts reads at one size; a million steps down once more. A value in words
  // ("Nenhum custo pago") has no digit to keep together, and breaks at its spaces instead of leaving its card.
  const text = String(value ?? "");
  const size =
    !text.includes("R$") && text.length <= 8
      ? "text-4xl"
      : text.length > 13
        ? "text-2xl @min-[19rem]:text-3xl"
        : "text-2xl @min-[15rem]:text-3xl @min-[19rem]:text-4xl";
  const number = (
    <span
      className={cn(
        "text-text-primary-dark font-extrabold tabular-nums",
        /\d/u.test(text) && "whitespace-nowrap",
        size,
      )}
    >
      {value}
    </span>
  );
  const top: CSSProperties | undefined = sharedRows ? { alignSelf: "start" } : undefined;
  const numberRow = visual ? (
    <span className="flex items-center justify-between gap-3">
      {number}
      {visual}
    </span>
  ) : (
    number
  );
  const body = (
    <>
      {/* In shared rows a title on one line starts where its neighbour's two lines start. */}
      {icon ? (
        <span style={top} className="text-text-primary flex items-center gap-2 text-base font-bold">
          <span className="text-primary flex shrink-0 items-center">{icon}</span>
          {title}
        </span>
      ) : (
        <span style={top} className="text-text-primary text-base font-bold">
          {title}
        </span>
      )}
      {pending !== undefined ? (
        <>
          {/* The number's place, the height of its line, with nothing that reads as a value. */}
          <span aria-hidden className="flex h-10 items-center">
            <span className="bg-grey-100 h-2 w-12 rounded-full" />
          </span>
          <span className="text-text-secondary-dark text-sm">{pending}</span>
        </>
      ) : sharedRows ? (
        // A container stops a subgrid (its layout containment), so the number's row is the container its size reads.
        <span className="@container min-w-0">{numberRow}</span>
      ) : (
        numberRow
      )}
      {line ? <span className="text-text-muted text-sm">{line}</span> : null}
    </>
  );
  const box = cn(
    "border-grey-100 bg-background-paper flex min-w-0 flex-col gap-2.5 rounded-xl border p-5",
    !sharedRows && "@container",
  );
  // The title, the number (or its quiet bar) and the line; a number not counted yet says why in a row of its own.
  const span = pending !== undefined && line ? 4 : 3;
  const rows: CSSProperties | undefined = sharedRows
    ? { display: "grid", gridRow: `span ${span}`, gridTemplateRows: "subgrid", alignContent: "start" }
    : undefined;
  return href ? (
    <Link
      href={href}
      style={rows}
      className={cn(box, "text-text-primary hover:border-grey-300 hover:text-text-primary no-underline", className)}
    >
      {body}
    </Link>
  ) : (
    <section style={rows} className={cn(box, className)}>
      {body}
    </section>
  );
}
