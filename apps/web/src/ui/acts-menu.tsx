"use client";

// The acts on a record, each confirmed in front of the person with what follows from it (docs/PLANO.md 4.6; the
// product rule "confirm a binding act in front of the person"), the refusal said in the dialog in words. ActsMenu is
// the "⋯" of a row, with only the acts the person may take on it; ConfirmButton is one act on a button of its own (a
// card's "Sair do escritório"). A choice made in the dialog (a function) and a note the act asks for (the operator's
// reason) are sent to run; the others are a yes. The server binds each act to its record. An act that needs steps of
// its own (deleting an account) is a link in the menu, to its page. An act whose effect the row does not show (a
// message sent, a person told, a module given) says what happened in the same dialog, with what comes next, and closes
// on "Entendi" (the product rule "say the outcome where the person acted"); the focus then goes back to the "⋯".
import Link from "next/link";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./button.tsx";
import { Dialog } from "./dialog.tsx";
import { Notice } from "./notice.tsx";
import { SelectField } from "./select-field.tsx";
import { TextAreaField } from "./text-area-field.tsx";
import { useKitWords } from "./unsaved.tsx";

export interface MenuAct {
  key: string;
  /** The item of the menu, or the button's words. */
  label: string;
  /** The dialog's question, in the person's words. */
  title: string;
  /** What follows from the act, read before confirming. */
  line?: string;
  /** The words of the dialog's primary, when "Confirmar" or "Salvar" would not say the act. */
  confirm?: string;
  /** A choice to make in the dialog, sent to run. */
  choose?: { label: string; options: { value: string; label: string }[]; value: string };
  /** A note the act asks for, written in the dialog and sent to run; with a minLength of 0 it may be left blank. */
  note?: { label: string; hint?: string; minLength: number; maxLength: number };
  run: (value?: string, note?: string) => Promise<{ code: string | null }>;
  /** Where the act takes the person once done, with a whole new page (the operator's visit opens the firm's pages). */
  after?: string;
  /** What happened and what comes next, said in the dialog once the act is done, when the row does not show it. */
  outcome?: { title: string; line?: string };
}

/** An item of the menu that opens the page of an act with steps of its own. */
export interface MenuLink {
  key: string;
  label: string;
  href: string;
}

export interface ActsWords {
  back: string;
  confirm: string;
  save: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
  /** The button that closes an act's outcome; the kit's own word when absent. */
  understood?: string;
}

/** `onClosed` runs whenever the act's dialog closes; `onDone` only once an act that succeeded is closed (its outcome read). */
function useAct(words: ActsWords, onClosed?: () => void, onDone?: () => void) {
  const [open, setOpen] = useState<MenuAct | null>(null);
  const [done, setDone] = useState<MenuAct["outcome"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => {
    if (pending) return;
    const succeeded = done !== null;
    setOpen(null);
    setDone(null);
    setError(null);
    // The native dialog gives the focus back to the item that opened it, hidden in the closed menu: move it on.
    if (onClosed) setTimeout(onClosed, 0);
    if (succeeded && onDone) setTimeout(onDone, 0);
  };
  const run = (act: MenuAct, value?: string, note?: string) =>
    start(async () => {
      const { code } = await act.run(value, note);
      if (code) setError(words.errors[code] ?? words.failed);
      else if (act.after) window.location.assign(act.after);
      else if (act.outcome) setDone(act.outcome);
      else {
        close();
        if (onDone) setTimeout(onDone, 0);
      }
    });
  const show = (act: MenuAct) => {
    setError(null);
    setDone(null);
    setOpen(act);
  };
  return { open, done, error, pending, close, run, show };
}

function ActDialog({ state, words }: { state: ReturnType<typeof useAct>; words: ActsWords }) {
  const { open, done, error, pending, close, run } = state;
  const kit = useKitWords();
  const asks = open ? Boolean(open.choose || open.note) : false;
  if (done) {
    return (
      <Dialog
        open
        onClose={close}
        title={done.title}
        unsaved={false}
        footer={
          <Button variant="primary" onClick={close} autoFocus>
            {words.understood ?? kit?.understood ?? words.back}
          </Button>
        }
      >
        {done.line ? <p className="text-text-secondary-dark text-sm">{done.line}</p> : null}
      </Dialog>
    );
  }
  return (
    <Dialog
      open={open !== null}
      onClose={close}
      title={open?.title ?? ""}
      footer={(back) =>
        open ? (
          <>
            <Button variant="outline" onClick={back} disabled={pending}>
              {words.back}
            </Button>
            <Button
              variant="primary"
              type={asks ? "submit" : "button"}
              form={asks ? `act-${open.key}` : undefined}
              onClick={asks ? undefined : () => run(open)}
              disabled={pending}
            >
              {pending ? words.working : (open.confirm ?? (open.choose ? words.save : words.confirm))}
            </Button>
          </>
        ) : null
      }
    >
      {open?.line ? <p className="text-text-secondary-dark text-sm">{open.line}</p> : null}
      {open && asks ? (
        <form
          id={`act-${open.key}`}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const value = data.get("value");
            const note = data.get("note");
            run(open, typeof value === "string" ? value : undefined, typeof note === "string" ? note : undefined);
          }}
        >
          {open.choose ? (
            <SelectField
              id={`act-${open.key}-valor`}
              name="value"
              label={open.choose.label}
              options={open.choose.options}
              defaultValue={open.choose.value}
              required
            />
          ) : null}
          {open.note ? (
            <TextAreaField
              id={`act-${open.key}-nota`}
              name="note"
              label={open.note.label}
              hint={open.note.hint}
              minLength={open.note.minLength || undefined}
              maxLength={open.note.maxLength}
              required={open.note.minLength > 0}
            />
          ) : null}
        </form>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Dialog>
  );
}

const ITEM =
  "text-text-primary hover:bg-grey-25 hover:text-text-primary flex h-10 w-full items-center rounded-md px-2.5 text-left text-sm font-semibold no-underline";

export function ActsMenu({
  label,
  icon,
  acts,
  words,
}: {
  label: string;
  /** The "⋯", drawn on the server so no icon code reaches the browser. */
  icon: ReactNode;
  acts: readonly (MenuAct | MenuLink)[];
  words: ActsWords;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const state = useAct(words, () => menu.current?.querySelector("summary")?.focus());
  if (acts.length === 0) return null;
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
          {acts.map((act) =>
            "href" in act ? (
              <Link
                key={act.key}
                href={act.href}
                onClick={() => {
                  if (menu.current) menu.current.open = false;
                }}
                className={ITEM}
              >
                {act.label}
              </Link>
            ) : (
              <button
                key={act.key}
                type="button"
                onClick={() => {
                  if (menu.current) menu.current.open = false;
                  state.show(act);
                }}
                className={ITEM}
              >
                {act.label}
              </button>
            ),
          )}
        </div>
      </details>
      <ActDialog state={state} words={words} />
    </>
  );
}

export function ConfirmButton({
  act,
  words,
  variant = "outline",
  size,
  disabled,
  className,
  onDone,
}: {
  act: MenuAct;
  words: ActsWords;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string;
  /** After the act succeeded and its outcome, when it has one, was closed. */
  onDone?: () => void;
}) {
  const state = useAct(words, undefined, onDone);
  return (
    <>
      <Button variant={variant} size={size} disabled={disabled} className={className} onClick={() => state.show(act)}>
        {act.label}
      </Button>
      <ActDialog state={state} words={words} />
    </>
  );
}
