// Where something stands along its way, at a glance (parity CA-015 and CA-021, the drawn path of ONE's "Andamento do
// caso", the owner's canvas "O caso em abas" of 2026-11-25): its steps in order, each a mark with what it is, joined
// by a line that fills as far as the way went; the step under way in the hue of waiting with a ring, those done in
// the primary's tint, those to come only outlined, and a step where the way stopped short grey with a cross. Across
// the card from a tablet on; on a phone, "Etapa 2 de 9: Documentos" with the way in small (`ProgressBar`) and the
// steps one under the other a tap away. `ProgressNow` says under it, in a sentence, with whom the thing is now.
//
// The colours that the stylesheet has no class for go inline (the site's CSS budget: the app and the site share one
// stylesheet, so a new utility here weighs on the public pages too).
import { CheckCircleIcon, CheckIcon, ClockIcon, XCircleIcon, XIcon } from "@phosphor-icons/react/ssr";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "./cn.ts";
import { ICON, TINT } from "./tone.ts";

export type ProgressState = "done" | "current" | "next" | "stopped";

export interface ProgressStep {
  key: string;
  /** The step in a word or two ("Assinatura"). */
  label: string;
  state: ProgressState;
  /** When it happened or began, already in words; nothing when it is not known. */
  when?: string | null;
  /** What the step is, as an icon of the app's set (16 px). */
  icon: ReactNode;
  /** Where the step is worked on (a card of the screen), for the steps that lead somewhere. */
  href?: string | null;
}

/** The words a screen reader hears beside each step, and the phone's line and toggle. */
export interface ProgressWords {
  /** What the steps are of ("O caminho do caso"). */
  label: string;
  states: Record<ProgressState, string>;
  /** "Etapa {position} de {total}: {step}", already filled. */
  compact: string;
  /** "Ver as etapas". */
  show: string;
}

const mix = (token: string, share: number, over = "transparent") =>
  `color-mix(in srgb, hsl(var(--${token})) ${share}%, ${over})`;

// The mark's look by state: the hue of waiting under way (never red, kept for risk and failure), the primary's tint
// once done, an outline still to come.
const MARK: Record<ProgressState, { className: string; style?: CSSProperties }> = {
  done: { className: "bg-primary-tint text-primary", style: { borderColor: mix("primary", 30) } },
  current: {
    className: "bg-warning-tint border-warning text-warning-dark ring-4",
    style: { "--tw-ring-color": mix("warning", 20, "hsl(var(--background-paper))") } as CSSProperties,
  },
  next: { className: "border-grey-200 text-text-disabled" },
  stopped: { className: "border-grey-200 bg-grey-50 text-text-muted" },
};

const LINE_EMPTY: CSSProperties = { background: "hsl(var(--grey-100))" };
const LINE_FILLED: CSSProperties = { background: mix("primary", 45, "hsl(var(--grey-100))") };

/** The last step reached (done, under way or stopped), from 0. */
function reachedOf(steps: readonly ProgressStep[]): number {
  return steps.reduce((last, step, index) => (step.state === "next" ? last : index), 0);
}

function Mark({ step, last }: { step: ProgressStep; last: boolean }) {
  const look = MARK[step.state];
  return (
    // The mark sits on the paper's own colour, its tint over it, so the line behind never shows through.
    <span aria-hidden className="bg-background-paper relative z-10 flex size-8 shrink-0 rounded-xl">
      <span
        className={cn("flex size-8 items-center justify-center rounded-xl border", look.className)}
        style={look.style}
      >
        {step.state === "stopped" ? (
          <XIcon size={16} weight="bold" />
        ) : step.state === "done" && last ? (
          <CheckIcon size={16} weight="bold" />
        ) : (
          step.icon
        )}
      </span>
    </span>
  );
}

function Words({ step, states, center }: { step: ProgressStep; states: ProgressWords["states"]; center: boolean }) {
  return (
    <span className={cn("flex min-w-0 flex-col gap-0.5", center ? "items-center text-center" : "items-start")}>
      <span
        className={cn(
          "text-xs font-semibold",
          step.state === "next" || step.state === "stopped" ? "text-text-muted" : "text-text-primary",
        )}
      >
        {step.label}
      </span>
      <span className="sr-only">{states[step.state]}</span>
      {step.when ? <span className="text-text-muted text-xs leading-4">{step.when}</span> : null}
    </span>
  );
}

/** The steps across, joined by a line filled as far as the way went (from a tablet on). */
function Across({ steps, words }: { steps: readonly ProgressStep[]; words: ProgressWords }) {
  const reached = reachedOf(steps);
  const filled = steps.length > 1 ? (reached / (steps.length - 1)) * 100 : 0;
  const edge = `calc(100% / ${steps.length * 2})`;
  return (
    <div className="relative">
      <span aria-hidden className="absolute" style={{ ...LINE_EMPTY, top: 15, height: 2, left: edge, right: edge }}>
        <span className="block h-full" style={{ ...LINE_FILLED, width: `${filled}%` }} />
      </span>
      <ol
        aria-label={words.label}
        className="relative grid list-none gap-2"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((step, index) => {
          const inner = (
            <>
              <Mark step={step} last={index === steps.length - 1} />
              <Words step={step} states={words.states} center />
            </>
          );
          return (
            <li
              key={step.key}
              aria-current={step.state === "current" ? "step" : undefined}
              className="flex flex-col items-center"
            >
              {step.href ? (
                <a href={step.href} className="flex flex-col items-center gap-1 rounded-xl no-underline">
                  {inner}
                </a>
              ) : (
                <span className="flex flex-col items-center gap-1">{inner}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The steps one under the other, the line running down between the marks (a phone, behind "Ver as etapas"). */
function Down({ steps, words }: { steps: readonly ProgressStep[]; words: ProgressWords }) {
  const reached = reachedOf(steps);
  return (
    <ol aria-label={words.label} className="flex list-none flex-col pt-3">
      {steps.map((step, index) => {
        const said = <Words step={step} states={words.states} center={false} />;
        return (
          <li key={step.key} aria-current={step.state === "current" ? "step" : undefined} className="flex gap-3">
            <span className="flex flex-col items-center">
              <Mark step={step} last={index === steps.length - 1} />
              {index < steps.length - 1 ? (
                <span
                  aria-hidden
                  className="flex-1"
                  style={{ ...(index < reached ? LINE_FILLED : LINE_EMPTY), width: 2, minHeight: 12, margin: "4px 0" }}
                />
              ) : null}
            </span>
            <span className="pb-3" style={{ paddingTop: 6 }}>
              {step.href ? (
                <a href={step.href} className="no-underline">
                  {said}
                </a>
              ) : (
                said
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The way in small, for a row of a list or a phone: one short bar per step, filled as far as the way went, the step
 * under way in the hue of waiting and one where the way stopped in grey. Read by assistive technology as its `label`.
 */
export function ProgressBar({
  steps,
  reached,
  state,
  label,
}: {
  steps: number;
  /** The step the way is at (or stopped at, or the last once it arrived), from 0. */
  reached: number;
  state: "progress" | "done" | "stopped";
  label: string;
}) {
  return (
    <span role="img" aria-label={label} className="flex" style={{ gap: 2 }}>
      {Array.from({ length: steps }, (_, index) => (
        <span
          key={index}
          className={cn(
            "h-1 rounded-full",
            index < reached || (state === "done" && index === reached)
              ? "bg-primary"
              : index === reached
                ? state === "stopped"
                  ? "bg-grey-300"
                  : "bg-warning"
                : "bg-grey-100",
          )}
          style={{ width: 12 }}
        />
      ))}
    </span>
  );
}

/** The steps of a way: across from a tablet on, and on a phone where it stands with the steps a tap away. */
export function ProgressSteps({ steps, words }: { steps: readonly ProgressStep[]; words: ProgressWords }) {
  const reached = reachedOf(steps);
  const ended = steps[reached]?.state === "done" && reached === steps.length - 1;
  const stopped = steps.some((step) => step.state === "stopped");
  return (
    <>
      <div className="hidden md:block">
        <Across steps={steps} words={words} />
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        <p className="text-text-primary text-sm font-semibold">{words.compact}</p>
        <ProgressBar
          steps={steps.length}
          reached={reached}
          state={stopped ? "stopped" : ended ? "done" : "progress"}
          label={words.compact}
        />
        <details>
          <summary className="text-text-secondary-dark cursor-pointer text-sm">{words.show}</summary>
          <Down steps={steps} words={words} />
        </details>
      </div>
    </>
  );
}

/**
 * With whom the thing is now and what happens at the step under way, in a sentence (`lead` in bold first), on the
 * tint of how the way stands: OneJur at work (its dot pulses), waiting for somebody (a clock), arrived (a check) or
 * stopped short (a cross). `aside` says since when, or what else a person should know of it.
 */
export function ProgressNow({
  tone,
  lead,
  text,
  aside,
}: {
  tone: "doing" | "waiting" | "done" | "stopped";
  lead: string;
  text: string;
  aside?: ReactNode;
}) {
  const hue = tone === "doing" ? "primary" : tone === "waiting" ? "warning" : tone === "done" ? "success" : "neutral";
  const Icon =
    tone === "waiting" ? ClockIcon : tone === "done" ? CheckCircleIcon : tone === "stopped" ? XCircleIcon : null;
  return (
    <div className={cn("flex items-start gap-3 rounded-md px-3.5 py-3", TINT[hue])}>
      {Icon ? (
        <span aria-hidden className={cn("flex shrink-0 pt-0.5", ICON[hue])}>
          <Icon size={18} weight="fill" />
        </span>
      ) : (
        <span aria-hidden className="bg-primary mt-1.5 size-2.5 shrink-0 animate-pulse rounded-full" />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-text-primary-dark text-sm">
          <strong className="font-semibold">{lead}</strong> {text}
        </span>
        {aside ? <span className="text-text-muted flex flex-wrap items-center gap-2 text-xs">{aside}</span> : null}
      </span>
    </div>
  );
}
