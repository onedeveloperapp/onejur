"use client";

// A setup in steps (docs/PLANO.md 4.6; the product rules "Continuar saves the step" and "a setup never leads away from
// itself"): one decision per screen, every step named in a list beside the card (the next one named over it on a
// phone), never only "Passo 3 de 5". Each step's fields sit in a form of their own that stays mounted, hidden, while
// another step is on screen, so going back or forward by the list loses nothing typed. The primary saves everything
// the step holds and goes on, or stays while the step says beside the field what is missing; a forward move by the
// list and "Continuar depois" save what is complete first (onLeave). Only the primary is filled; what acts at once
// inside a step is the step's own outlined button. The closest part is Card (the surface); it has no steps.
import { CheckIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./button.tsx";
import { cn } from "./cn.ts";
import { fillTemplate } from "./fill-template.ts";

export interface WizardStep {
  key: string;
  /** The step's short name in the list of steps. */
  label: string;
  title: string;
  /** One line under the title. */
  hint?: string;
  /** What the step asks is in place: the list marks it. */
  done?: boolean;
  content: ReactNode;
  /** The primary's own act, given the step's form: resolve true to go on, false to stay (the step says why). */
  onPrimary?: (form: HTMLFormElement) => Promise<boolean> | boolean;
  /** What a forward move by the list or "Continuar depois" saves first: what is typed and complete. */
  onLeave?: (form: HTMLFormElement) => Promise<boolean> | boolean;
  /** The primary's words here, when it is a decision ("Aprovar e continuar"); else Continuar, or Concluir at the end. */
  primaryLabel?: string;
  /** What the primary says while the step's act runs: the act's own word ("Registrando"), never "Salvando". */
  busyLabel?: string;
  /** The primary waits until the step can go on. Default: true. */
  canAdvance?: boolean;
}

export interface WizardWords {
  /** "Passo {current} de {total}" */
  stepOf: string;
  /** "Passo {current} de {total} · a seguir, {next}" */
  stepNext: string;
  /** The name of the list of steps, for assistive technology. */
  steps: string;
  /** Said after a step that is done, for assistive technology. */
  stepDone: string;
  back: string;
  continue: string;
  finish: string;
  working: string;
}

export function SetupWizard({
  steps,
  index,
  onIndexChange,
  onComplete,
  later,
  words,
}: {
  steps: readonly WizardStep[];
  /** The step on screen, the flow's own: the flow opens where something is missing. */
  index: number;
  onIndexChange: (next: number) => void;
  /**
   * After the last step's primary went through. A flow whose last step ends it in its own act (it saves and then answers,
   * with what that save returned in hand) leaves this out.
   */
  onComplete?: () => void | Promise<void>;
  /** "Continuar depois": it saves what is complete in the step, then the flow sets the setup aside. */
  later?: { label: string; run: () => void | Promise<void> };
  words: WizardWords;
}) {
  const at = Math.max(0, Math.min(steps.length - 1, index));
  const step = steps[at];
  const forms = useRef<(HTMLFormElement | null)[]>([]);
  const [acting, setActing] = useState(false);
  const isLast = at === steps.length - 1;
  const canAdvance = step?.canAdvance ?? true;

  // A step that came on screen takes the focus the disabled primary dropped, so the keyboard goes on from its title.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shown = useRef<number | null>(null);
  useEffect(() => {
    const before = shown.current;
    shown.current = at;
    if (before === null || before === at) return;
    const active = document.activeElement;
    if (!active || active === document.body) titleRef.current?.focus();
  }, [at]);

  if (!step) return null;

  const run = async (act: ((form: HTMLFormElement) => Promise<boolean> | boolean) | undefined): Promise<boolean> => {
    const form = forms.current[at];
    if (!act || !form) return true;
    setActing(true);
    try {
      return await act(form);
    } finally {
      setActing(false);
    }
  };

  const primary = async () => {
    if (acting || !canAdvance) return;
    if (!(await run(step.onPrimary))) return;
    if (isLast) {
      if (!onComplete) return;
      setActing(true);
      try {
        await onComplete();
      } finally {
        setActing(false);
      }
    } else onIndexChange(at + 1);
  };

  const go = async (next: number) => {
    if (acting || next === at) return;
    if (next > at && !(await run(step.onLeave))) return;
    onIndexChange(next);
  };

  const setAside = async () => {
    if (acting || !later) return;
    if (!(await run(step.onLeave))) return;
    setActing(true);
    try {
      await later.run();
    } finally {
      setActing(false);
    }
  };

  const following = steps[at + 1];
  const where = { current: at + 1, total: steps.length };

  return (
    <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label={words.steps} className="hidden lg:block">
        <ol className="flex flex-col gap-1">
          {steps.map((item, i) => {
            const current = i === at;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  aria-current={current ? "step" : undefined}
                  disabled={current || acting}
                  onClick={() => void go(i)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm",
                    current
                      ? "bg-background-paper text-text-primary font-semibold shadow-sm"
                      : "text-text-secondary-dark enabled:hover:bg-grey-50 enabled:cursor-pointer",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                      current
                        ? "bg-primary-fill text-text-contrast border-transparent"
                        : item.done
                          ? "bg-success-tint text-success border-transparent"
                          : "border-grey-200 bg-background-paper text-text-muted",
                    )}
                  >
                    {item.done && !current ? <CheckIcon size={14} weight="bold" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {item.done && !current ? <span className="sr-only">{words.stepDone}</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="border-grey-100 bg-background-paper flex min-w-0 flex-col gap-6 rounded-xl border p-6">
        <div aria-hidden className="flex items-center gap-1.5 lg:hidden">
          {steps.map((item, i) => (
            <span
              key={item.key}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i < at ? "bg-primary" : i === at ? "bg-primary/60" : "bg-grey-100",
              )}
            />
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-text-muted text-sm">
            {following ? (
              <>
                <span className="lg:hidden">{fillTemplate(words.stepNext, { ...where, next: following.label })}</span>
                <span className="hidden lg:inline">{fillTemplate(words.stepOf, where)}</span>
              </>
            ) : (
              fillTemplate(words.stepOf, where)
            )}
          </p>
          <h2 ref={titleRef} tabIndex={-1} className="text-text-primary text-2xl font-extrabold outline-none">
            {step.title}
          </h2>
          {step.hint ? <p className="text-text-secondary-dark text-base">{step.hint}</p> : null}
        </div>

        {steps.map((item, i) => (
          <form
            key={item.key}
            id={`passo-${item.key}`}
            ref={(element) => {
              forms.current[i] = element;
            }}
            hidden={i !== at}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (i === at) void primary();
            }}
            className="flex flex-col gap-5"
          >
            {item.content}
          </form>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="text" disabled={at === 0 || acting} onClick={() => onIndexChange(at - 1)}>
            {words.back}
          </Button>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {later ? (
              <Button variant="text" disabled={acting} onClick={() => void setAside()}>
                {later.label}
              </Button>
            ) : null}
            <Button type="submit" form={`passo-${step.key}`} disabled={acting || !canAdvance}>
              {acting
                ? (step.busyLabel ?? words.working)
                : (step.primaryLabel ?? (isLast ? words.finish : words.continue))}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
