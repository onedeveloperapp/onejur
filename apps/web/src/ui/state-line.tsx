// Where one thing stands, in a line (D2, approved: the line says the progress and does not hold the screen; the product
// rule "where things stand is said in icon and colour"). While OneJur works (`doing`, the default) the dot pulses;
// what does not touch the same thing stays free, so this is never a layer or a lock. The other states take their icon
// and their hue on the line's tint, the words always saying the state too: waiting (a clock, amber), done (a check,
// green), to look at or act on (an exclamation, the attention accent), failed (a cross, red, only for a failure) and
// information (grey). On a phone a state of several words goes under the words (`statusBelow`), never beside them.
import { CheckCircleIcon, ClockIcon, InfoIcon, WarningCircleIcon, XCircleIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { ICON, TINT, type Tone } from "./tone.ts";

export type StateTone = "doing" | "waiting" | "done" | "attention" | "failed" | "info";

/** The kit's hue of each state, for a chip that says the same state (CardTitle's `state`). */
export const STATE_TONE: Record<StateTone, Tone> = {
  doing: "primary",
  waiting: "warning",
  done: "success",
  attention: "attention",
  failed: "error",
  info: "neutral",
};

const ICONS = {
  waiting: ClockIcon,
  done: CheckCircleIcon,
  attention: WarningCircleIcon,
  failed: XCircleIcon,
  info: InfoIcon,
} as const;

export function StateLine({
  doing,
  tone = "doing",
  progress,
  aside,
  statusBelow = false,
  className,
}: {
  /** The words of the line: what OneJur is doing, or the thing and where it stands. */
  doing: string;
  tone?: StateTone;
  progress?: ReactNode;
  /** The state on the right ("Assinado", "Desde ontem"). */
  aside?: ReactNode;
  /** On a phone, the state on its own line under the words. */
  statusBelow?: boolean;
  className?: string;
}) {
  const hue = STATE_TONE[tone];
  const Icon = tone === "doing" ? null : ICONS[tone];
  return (
    <div
      role={tone === "doing" ? "status" : undefined}
      className={cn("flex items-start gap-3 rounded-md px-3.5 py-3", TINT[hue], className)}
    >
      {/* The mark stays beside the first line of the words when a phone wraps them. */}
      {Icon ? (
        <span aria-hidden className={cn("flex shrink-0 pt-0.5", ICON[hue])}>
          <Icon size={18} weight="fill" />
        </span>
      ) : (
        <span aria-hidden className="bg-primary mt-1.5 size-2.5 shrink-0 animate-pulse rounded-full" />
      )}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-text-primary-dark text-base font-semibold">{doing}</span>
        {progress ? <span className="text-text-muted text-sm">{progress}</span> : null}
        {aside ? (
          <span
            className={cn("text-text-muted text-xs", statusBelow ? "basis-full sm:ml-auto sm:basis-auto" : "ml-auto")}
          >
            {aside}
          </span>
        ) : null}
      </span>
    </div>
  );
}
