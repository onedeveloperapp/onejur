"use client";

// A question in front of the person (docs/PLANO.md 4.6; the product rule "confirm a binding act in front of the
// person"): the browser's own modal dialog, centered, with the title, what follows from the act, and the buttons at its
// foot. The focus goes in to the first field, or to the dialog, and comes back to what opened it; Escape and a click
// outside close it, asking first when a field of it was changed (the kit's one guard, ui/unsaved.tsx), since a reason
// typed for an act is the person's work. A registration never opens here: it opens in the side panel.
import { useEffect, useRef, type ReactNode } from "react";
import { PanelProvider, UnsavedQuestion, type UnsavedWords, useUnsavedGuard } from "./unsaved.tsx";

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  unsaved,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  /** The buttons; given as a function, its "back" closes through the guard, as Escape does. */
  footer: ReactNode | ((close: () => void) => ReactNode);
  /** The question before closing on what was typed: the kit's by default; `false` for a dialog that asks its own. */
  unsaved?: UnsavedWords | false;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const guard = useUnsavedGuard(unsaved, false);
  const { reset } = guard;
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      reset();
      d.showModal();
      d.querySelector<HTMLElement>("select, input, textarea")?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, reset]);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (guard.asking) guard.keep();
        else guard.request(onClose);
      }}
      onClick={(event) => {
        if (event.target === dialog.current && !guard.asking) guard.request(onClose);
      }}
      {...guard.watch}
      className="bg-background-paper text-text-primary backdrop:bg-background-deep/50 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-0 shadow-lg"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 className="text-text-primary-dark text-lg font-bold">{title}</h2>
        <PanelProvider value={{ close: () => guard.request(onClose), markUnsaved: guard.mark }}>
          {children}
        </PanelProvider>
        {guard.asking && guard.words ? (
          <UnsavedQuestion words={guard.words} onKeep={guard.keep} onLeave={onClose} />
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            {typeof footer === "function" ? footer(() => guard.request(onClose)) : footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
