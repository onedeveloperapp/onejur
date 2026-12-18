// A share of a whole at a glance, beside its x/y (app-ux: "a count that is a share of a whole may take a ring beside its
// x/y"; the old "Medidor circular" of the funnel's cards, the owner, 2026-11-11 and 2026-11-12): a ring on a grey track,
// filled by the share from the top, the percentage in its centre. Drawn in SVG with the tokens' own variables inline,
// in the hue of the tone's dot, so it adds nothing to the stylesheet every page loads and follows the dark theme. A part
// that exists keeps a sliver, so small never reads as none; a whole of nothing draws no ring.
import { cn } from "./cn.ts";
import { HUE, type Tone } from "./tone.ts";

/** A circle whose length is 100, so a share is its own dash. */
const R = 15.9155;

export function Ring({
  part,
  whole,
  tone = "primary",
  size = 48,
  label,
  className,
}: {
  part: number;
  whole: number;
  tone?: Tone;
  size?: number;
  /** What the ring says to assistive technology ("29% do total"). */
  label: string;
  className?: string;
}) {
  if (whole <= 0) return null;
  const share = Math.min(100, Math.max(0, Math.round((part / whole) * 100)));
  const drawn = part > 0 ? Math.max(share, 3) : 0;
  return (
    <span
      role="img"
      aria-label={label}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden viewBox="0 0 36 36" width={size} height={size} className="absolute inset-0">
        <circle cx="18" cy="18" r={R} fill="none" strokeWidth="3.2" style={{ stroke: "hsl(var(--grey-100))" }} />
        {drawn > 0 ? (
          <circle
            cx="18"
            cy="18"
            r={R}
            fill="none"
            strokeWidth="3.2"
            strokeLinecap="round"
            // From the top: the dash starts a quarter of the circle before where a circle's path begins.
            strokeDasharray={`${drawn} ${100 - drawn}`}
            strokeDashoffset="25"
            style={{ stroke: `hsl(var(${HUE[tone]}))` }}
          />
        ) : null}
      </svg>
      <span aria-hidden className="text-text-secondary-dark relative text-xs font-semibold tabular-nums">
        {share}%
      </span>
    </span>
  );
}
