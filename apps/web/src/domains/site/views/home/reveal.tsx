// A block of the home that rises once when it reaches the screen (parity SP-016): a server component that only marks
// the block (`data-reveal`); the one watcher of the page (`app/(site)/_inicio/reveal-watcher.tsx`) hides what starts
// below the fold and lets it rise when it arrives. With no script, or with less motion asked, the block is simply there.
import type { CSSProperties, ReactNode } from "react";

export function Reveal({
  stagger,
  className,
  children,
}: {
  /** Seconds between the children, which then rise one after the other; none: the block rises whole. */
  stagger?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-reveal=""
      data-reveal-stagger={stagger}
      style={stagger ? ({ "--reveal-stagger": `${stagger}s` } as CSSProperties) : undefined}
      className={className}
    >
      {children}
    </div>
  );
}
