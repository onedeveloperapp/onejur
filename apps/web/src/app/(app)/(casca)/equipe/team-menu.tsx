"use client";

// The "⋯" of a row of the team (parity ID-019): only the acts the person may take on that row (teamActions), each
// confirmed in front of them with what follows from it, and the refusal said in the dialog in words. A change of
// function is chosen in the dialog; the others are a yes. The server binds each act to its row.
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Dialog } from "../../../../ui/dialog.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";

export interface TeamAct {
  key: string;
  /** The item of the menu. */
  label: string;
  /** The dialog's question, in the person's words. */
  title: string;
  /** What follows from the act, read before confirming. */
  line?: string;
  /** A choice to make in the dialog (the function), sent to run. */
  choose?: { label: string; options: { value: string; label: string }[]; value: string };
  run: (value?: string) => Promise<{ code: string | null }>;
}

export interface TeamMenuWords {
  back: string;
  confirm: string;
  save: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

export function TeamMenu({
  label,
  icon,
  acts,
  words,
}: {
  label: string;
  /** The "⋯", drawn on the server so no icon code reaches the browser. */
  icon: ReactNode;
  acts: TeamAct[];
  words: TeamMenuWords;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState<TeamAct | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (acts.length === 0) return null;

  const close = () => {
    if (pending) return;
    setOpen(null);
    setError(null);
  };
  const run = (act: TeamAct, value?: string) =>
    start(async () => {
      const { code } = await act.run(value);
      if (code) setError(words.errors[code] ?? words.failed);
      else setOpen(null);
    });

  return (
    <>
      <details ref={menu} className="relative">
        <summary
          aria-label={label}
          className="text-text-muted hover:bg-grey-25 flex size-10 cursor-pointer list-none items-center justify-center rounded-md [&::-webkit-details-marker]:hidden"
        >
          {icon}
        </summary>
        <div className="border-grey-100 bg-background-paper absolute right-0 z-20 mt-1 flex w-60 flex-col rounded-md border p-1.5 shadow-lg">
          {acts.map((act) => (
            <button
              key={act.key}
              type="button"
              onClick={() => {
                if (menu.current) menu.current.open = false;
                setError(null);
                setOpen(act);
              }}
              className="text-text-primary hover:bg-grey-25 flex h-10 w-full items-center rounded-md px-2.5 text-left text-sm font-semibold"
            >
              {act.label}
            </button>
          ))}
        </div>
      </details>
      <Dialog
        open={open !== null}
        onClose={close}
        title={open?.title ?? ""}
        footer={
          open ? (
            <>
              <Button variant="outline" onClick={close} disabled={pending}>
                {words.back}
              </Button>
              <Button
                variant="primary"
                type={open.choose ? "submit" : "button"}
                form={open.choose ? `act-${open.key}` : undefined}
                onClick={open.choose ? undefined : () => run(open)}
                disabled={pending}
              >
                {pending ? words.working : open.choose ? words.save : words.confirm}
              </Button>
            </>
          ) : null
        }
      >
        {open?.line ? <p className="text-text-secondary-dark text-sm">{open.line}</p> : null}
        {open?.choose ? (
          <form
            id={`act-${open.key}`}
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("value");
              run(open, typeof value === "string" ? value : undefined);
            }}
          >
            <SelectField
              id={`act-${open.key}-valor`}
              name="value"
              label={open.choose.label}
              options={open.choose.options}
              defaultValue={open.choose.value}
              required
            />
          </form>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </Dialog>
    </>
  );
}
