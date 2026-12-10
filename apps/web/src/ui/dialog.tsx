"use client";

// A question in front of the person (docs/PLANO.md 4.6; the product rule "confirm a binding act in front of the
// person"): the browser's own modal dialog, centered, with the title, what follows from the act, and the buttons at its
// foot. The focus goes in to the first field, or to the dialog, and comes back to what opened it; Escape and a click
// outside close it. A registration never opens here: it opens in the side panel.
import { useEffect, useRef, type ReactNode } from "react";

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  footer: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.querySelector<HTMLElement>("select, input, textarea")?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      className="bg-background-paper text-text-primary backdrop:bg-text-primary-dark/30 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-0 shadow-lg"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 className="text-text-primary-dark text-lg font-bold">{title}</h2>
        {children}
        <div className="flex flex-wrap justify-end gap-2">{footer}</div>
      </div>
    </dialog>
  );
}
