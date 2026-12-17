"use client";

// The filing sheet's steps, one at a time (the owner of ONE's canvas of 2026-11-24): the list of the court's steps
// beside, the current one open with what to do there and each value it asks, ready to copy; "Próximo" and "Voltar"
// walk them as the lawyer walks the court's screen. A value the case lacks is said missing in its place, never filled.
// The last step sends the lawyer back to the case, where the receipt is kept. Its words come said from the server.
import { ArrowLeftIcon, ArrowRightIcon, InfoIcon, ReceiptIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "../../../../../../../ui/button.tsx";
import { Card } from "../../../../../../../ui/card.tsx";
import { Chip } from "../../../../../../../ui/chip.tsx";
import { cn } from "../../../../../../../ui/cn.ts";
import { CopyButton } from "./copy-button.tsx";

export type ShownRow = {
  id: string;
  label: string;
  /** The value as a person reads it; null where the case lacks it. */
  shown: string | null;
  copy: string | null;
  note: string | null;
  missing: boolean;
};

export type ShownStep = {
  id: string;
  title: string;
  hint: string;
  /** What the step lacks, in a word ("Falta o e-mail"); null when nothing. */
  lack: string | null;
  groups: { id: string; title: string | null; rows: ShownRow[] }[];
};

export type SheetGuideWords = {
  steps: string;
  /** "Passo {number} de {count}". */
  stepOf: string;
  next: string;
  previous: string;
  copy: string;
  /** "Copiar {label}". */
  copyLabel: string;
  copied: string;
  missing: string;
  keepReceipt: string;
  /** Said beside the values OneJur read, where the lawyer checks them. */
  mayErr: string;
};

export function SheetGuide({
  steps,
  receiptHref,
  words,
}: {
  steps: ShownStep[];
  receiptHref: string;
  words: SheetGuideWords;
}) {
  const [at, setAt] = useState(0);
  const moved = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // The reader is taken to the step they moved to; never on the page's first paint.
    if (moved.current) heading.current?.focus();
  }, [at]);
  const go = (index: number) => {
    moved.current = true;
    setAt(Math.max(0, Math.min(steps.length - 1, index)));
  };
  const step = steps[at];
  if (!step) return null;
  const last = at === steps.length - 1;
  const stepOf = (number: number) =>
    words.stepOf.replace("{number}", String(number)).replace("{count}", String(steps.length));

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)] md:items-start">
      <Card as="nav" aria-label={words.steps} className="p-3">
        <ol className="flex flex-col gap-1">
          {steps.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                aria-current={index === at ? "step" : undefined}
                onClick={() => go(index)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm",
                  index === at
                    ? "bg-primary-tint text-text-primary font-semibold"
                    : "text-text-secondary-dark hover:bg-grey-25",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    index < at ? "bg-primary text-text-contrast" : "bg-grey-50 text-text-primary",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">{item.title}</span>
                {item.lack ? <span aria-hidden className="bg-warning size-2 shrink-0 rounded-full" /> : null}
              </button>
            </li>
          ))}
        </ol>
      </Card>
      <Card aria-labelledby={`passo-${step.id}`}>
        <div className="flex flex-col gap-1">
          <span className="text-text-muted text-xs font-semibold">{stepOf(at + 1)}</span>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id={`passo-${step.id}`}
              ref={heading}
              tabIndex={-1}
              className="text-text-primary text-lg font-bold outline-none"
            >
              {step.title}
            </h2>
            {step.lack ? <Chip tone="warning">{step.lack}</Chip> : null}
          </div>
        </div>
        <p className="text-text-secondary-dark text-sm">{step.hint}</p>
        {step.groups.some((group) => group.rows.some((row) => !row.missing)) ? (
          <p className="text-text-muted flex items-start gap-1.5 text-xs">
            <InfoIcon size={14} aria-hidden className="mt-0.5 shrink-0" />
            {words.mayErr}
          </p>
        ) : null}
        {step.groups.map((group) => (
          <section key={group.id} className="flex flex-col gap-1.5">
            {group.title ? <h3 className="text-text-primary text-sm font-bold">{group.title}</h3> : null}
            <dl className="border-grey-100 divide-grey-100 flex flex-col divide-y rounded-md border">
              {group.rows.map((row) => (
                <div key={row.id} className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                  <dt className="text-text-muted text-xs font-semibold sm:w-48 sm:shrink-0">{row.label}</dt>
                  <dd className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                    <span className="flex min-w-0 flex-col">
                      {row.missing ? (
                        <Chip tone="warning">{words.missing}</Chip>
                      ) : (
                        <span className="text-text-primary text-sm font-semibold break-words">{row.shown}</span>
                      )}
                      {row.note ? <span className="text-text-muted text-xs">{row.note}</span> : null}
                    </span>
                    {row.copy ? (
                      <CopyButton
                        value={row.copy}
                        label={words.copyLabel.replace("{label}", row.label)}
                        copyWord={words.copy}
                        copiedWord={words.copied}
                      />
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {at > 0 ? (
            <Button variant="outline" size="sm" onClick={() => go(at - 1)}>
              <ArrowLeftIcon size={16} aria-hidden />
              {words.previous}
            </Button>
          ) : (
            <span />
          )}
          {last ? (
            <ButtonLink href={receiptHref} size="sm">
              <ReceiptIcon size={16} aria-hidden />
              {words.keepReceipt}
            </ButtonLink>
          ) : (
            <Button size="sm" onClick={() => go(at + 1)}>
              {words.next}
              <ArrowRightIcon size={16} aria-hidden />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
