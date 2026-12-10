// A state in a word and a dot (docs/PLANO.md 4.6; the canvas's "Com o escritório", "Com o cliente"): the hue on the
// dot, the word in the text colour.
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { DOT, type Tone } from "./tone.ts";

export function Chip({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "bg-grey-50 text-text-primary inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap",
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[tone])} />
      {children}
    </span>
  );
}
