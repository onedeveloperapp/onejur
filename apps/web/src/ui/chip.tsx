// A state in a word and a dot (docs/PLANO.md 4.6; the canvas's "Com o escritório", "Com o cliente"): the hue on the
// dot, the word in the text colour.
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { DOT, type Tone } from "./tone.ts";

export function Chip({
  tone = "neutral",
  wrap = false,
  className,
  children,
}: {
  tone?: Tone;
  /** A long chip (a list's cut, said in full) breaks its words on a narrow screen instead of pushing the page wider. */
  wrap?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "bg-grey-50 text-text-primary inline-flex gap-1.5 px-3 text-xs font-semibold",
        wrap ? "min-w-0 items-start rounded-2xl py-1.5" : "h-7 items-center rounded-full whitespace-nowrap",
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", wrap && "mt-1", DOT[tone])} />
      {children}
    </span>
  );
}
