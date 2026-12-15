// The layered media of the home's top (parity SP-015): the product's screen in a browser's chrome, with a halo of the
// primary behind it, and loose cards over its edges at different depths that float a few times and rest. Below lg the
// cards leave the edges and line up under the screen, so nothing covers what they say. The cards are what the product
// says, never decoration: a screen reader reads them. Server components.
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../../../ui/cn.ts";
import { HUE, type Hue } from "./tone.ts";

/** A browser's chrome around a drawn screen, the address bar saying the data are invented. */
export function ProductFrame({ address, children }: { address: string; children: ReactNode }) {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-8 -top-10 -bottom-16"
        style={{
          background: "radial-gradient(ellipse 60% 55% at 50% 45%, hsl(var(--primary) / 0.18), transparent 70%)",
        }}
      />
      <div className="border-grey-100 bg-background-paper shadow-darker-xs relative w-full overflow-hidden rounded-3xl border">
        <div className="border-grey-100 bg-grey-25 flex h-9 items-center gap-1.5 border-b px-4">
          <span className="bg-grey-200 size-2.5 rounded-full" />
          <span className="bg-grey-200 size-2.5 rounded-full" />
          <span className="bg-grey-200 size-2.5 rounded-full" />
          <span className="bg-grey-50 text-text-secondary mx-auto rounded-full px-4 py-0.5 text-xs">{address}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

export interface Satellite {
  children: ReactNode;
  position: "top-right" | "bottom-left";
  /** Seconds, so two floats never move together. */
  floatDelay?: number;
}

const POSITION: Record<Satellite["position"], string> = {
  "top-right": "lg:absolute lg:-top-8 lg:-right-6 xl:-right-10",
  "bottom-left": "lg:absolute lg:-bottom-8 lg:-left-6 xl:-left-12",
};

export function ProductComposition({ frame, satellites }: { frame: ReactNode; satellites: readonly Satellite[] }) {
  return (
    <div className="relative isolate">
      <div data-composition-frame className="relative z-10">
        {frame}
      </div>
      {/* On a phone the cards line up under the screen; from lg the row dissolves and each card sits on an edge. */}
      <div className="mt-4 flex flex-wrap items-start justify-center gap-3 lg:contents">
        {satellites.map((satellite) => (
          <div key={satellite.position} data-composition-satellite className={cn("z-20", POSITION[satellite.position])}>
            {/* The shadow rides on the layer that floats, so no second edge stays behind it. */}
            <div
              className="mkt-float shadow-darker-sm rounded-2xl"
              style={{ "--float-delay": `${satellite.floatDelay ?? 0}s` } as CSSProperties}
            >
              {satellite.children}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const CHIP = "border-grey-100 bg-background-paper rounded-2xl border px-4 py-3";

/** A count with its label and a pill in the family's hue under it, the pill's words in a text colour. */
export function KpiChip({ label, value, delta, hue }: { label: string; value: string; delta: string; hue: Hue }) {
  return (
    <div className={CHIP}>
      <p className="text-text-secondary text-xs">{label}</p>
      <p className="flex items-baseline gap-2">
        <span className="font-display text-text-primary text-2xl font-bold tabular-nums">{value}</span>
        <span className={cn("text-text-primary rounded-full px-1.5 py-0.5 text-xs font-semibold", HUE[hue].soft)}>
          {delta}
        </span>
      </p>
    </div>
  );
}

/** What the product is doing, as a card: who, with the family's icon on its disc, and the words. */
export function MessageChip({ author, text, icon, hue }: { author: string; text: string; icon: ReactNode; hue: Hue }) {
  return (
    <div className={cn(CHIP, "flex max-w-72 items-start gap-3")}>
      <span
        aria-hidden
        className={cn("flex size-9 flex-none items-center justify-center rounded-full", HUE[hue].soft, HUE[hue].text)}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-text-primary text-xs font-bold">{author}</span>
        <span className="text-text-primary text-sm leading-5">{text}</span>
      </span>
    </div>
  );
}
