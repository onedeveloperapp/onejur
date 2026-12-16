// A funnel drawn as a funnel (docs/PLANO.md 4.6; parity MK-007, the user's ask of 2026-12-05): one section per step,
// stacked from the widest, each a trapezoid whose top is its own count and whose bottom is the next step's, the last a
// rectangle; the count inside, the step's name and share beside it. Drawn on the server, in SVG stretched to its row
// so it fits any width, the words in HTML with the text's inks. It is an ordered list whose items each say their step
// in one sentence to assistive technology, the drawing hidden from it. Closest to the kit's DayBars (a count drawn by
// its size); nothing in the kit drew a funnel, and the one of MUI X is of a paid licence (rule 20). The steps come in
// order, each at most the one before: the caller keeps the data a funnel (funnelSteps of @onejur/rules/funil).
import { cn } from "./cn.ts";

export interface FunnelChartStep {
  key: string;
  label: string;
  value: number;
  /** Beside the label, already written for the reader ("80%"). */
  share?: string;
  /** The step in one sentence, for assistive technology and on hover ("Triagem: 4 de 5 leads"). */
  hint?: string;
}

/** The narrowest a section is drawn, in percent of the width: a step of zero still shows its number in a shape. */
const MIN_WIDTH = 22;

/** One hue, light to dark down the funnel (a sequence, never categories): the deepest step is the goal. */
const FILL = ["fill-primary/10", "fill-primary/15", "fill-primary/20", "fill-primary/25", "fill-primary/30"];
const GOAL_FILL = "fill-primary/40";

export function FunnelChart({
  steps,
  label,
  className,
}: {
  steps: readonly FunnelChartStep[];
  /** What the funnel counts, for assistive technology. */
  label: string;
  className?: string;
}) {
  const max = Math.max(1, ...steps.map((step) => step.value));
  const width = (value: number) => MIN_WIDTH + ((100 - MIN_WIDTH) * Math.max(0, value)) / max;
  return (
    <ol aria-label={label} className={cn("m-0 flex list-none flex-col gap-0.5 p-0", className)}>
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const top = width(step.value);
        const bottom = last ? top : width(steps[index + 1]?.value ?? step.value);
        const points = [
          `${50 - top / 2},0`,
          `${50 + top / 2},0`,
          `${50 + bottom / 2},10`,
          `${50 - bottom / 2},10`,
        ].join(" ");
        const sentence = step.hint ?? [`${step.label}: ${step.value}`, step.share].filter(Boolean).join(", ");
        return (
          <li
            key={step.key}
            title={step.hint}
            className="grid grid-cols-[minmax(0,3fr)_minmax(6.5rem,2fr)] items-center gap-3"
          >
            <span className="sr-only">{sentence}</span>
            <span aria-hidden className="relative block h-11">
              <svg
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                aria-hidden
                className="absolute inset-0 h-full w-full overflow-visible"
              >
                <polygon
                  points={points}
                  className={cn("stroke-primary/60", last ? GOAL_FILL : FILL[Math.min(index, FILL.length - 1)])}
                  strokeWidth={1.25}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <span className="text-text-primary relative flex h-full items-center justify-center text-sm font-bold tabular-nums">
                {step.value}
              </span>
            </span>
            <span aria-hidden className="flex min-w-0 flex-col">
              <span className={cn("text-text-primary truncate text-sm", last && "font-semibold")}>{step.label}</span>
              {step.share ? <span className="text-text-muted text-xs tabular-nums">{step.share}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
