"use client";

// A panel over the right side of the screen (docs/PLANO.md 4.6: a panel loads when it first appears), drawn by a route
// the frame intercepts, so its content is read on the server only when it is opened. It is the browser's own modal
// dialog: the focus goes in and comes back, Escape closes it, the page under it is inert. Closing it goes back to the
// address the person came from, or does what the island that opened it says; on a phone it takes the whole width.
// What was typed in it is kept: closing on a changed field asks first, by the kit's one guard (ui/unsaved.tsx).
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn.ts";
import { Button } from "./button.tsx";
import { PanelProvider, UnsavedQuestion, usePanel, useUnsavedGuard, type UnsavedWords } from "./unsaved.tsx";

export function Drawer({
  title,
  closeLabel,
  closeIcon,
  children,
  onClose,
  footer,
  wide = false,
  unsaved,
}: {
  title: string;
  closeLabel: string;
  closeIcon: ReactNode;
  children: ReactNode;
  /** An island's own panel: what closing does, in place of going back. */
  onClose?: () => void;
  /** Buttons that stay in sight at the foot while the content scrolls. */
  footer?: ReactNode;
  /** For content of many fields side by side. */
  wide?: boolean;
  /** The question before closing on what was typed: the kit's by default; `false` for a panel that asks its own. */
  unsaved?: UnsavedWords | false;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  const guard = useUnsavedGuard(unsaved, true);
  const leave = () => (onClose ? onClose() : router.back());
  const close = () => guard.request(leave);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        // Escape while the question is asked answers it as "keep writing".
        if (guard.asking) guard.keep();
        else close();
      }}
      onClick={(event) => {
        if (event.target === dialog.current && !guard.asking) close();
      }}
      {...guard.watch}
      className={cn(
        "bg-background-paper text-text-primary backdrop:bg-background-deep/50 fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full p-0 shadow-lg",
        wide ? "max-w-3xl" : "max-w-md",
      )}
    >
      <div className="flex h-full flex-col">
        <div className="border-grey-100 flex items-center justify-between gap-3 border-b px-5 py-4">
          <h2 className="text-text-primary-dark text-xl font-extrabold">{title}</h2>
          <button
            type="button"
            onClick={close}
            aria-label={closeLabel}
            className="text-text-primary hover:bg-grey-25 inline-flex size-11 cursor-pointer items-center justify-center rounded-md"
          >
            {closeIcon}
          </button>
        </div>
        {/* The footer is the panel's too: its "Cancelar" (PanelCancel) closes through the guard. */}
        <PanelProvider value={{ close, markUnsaved: guard.mark }}>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>
          {guard.asking && guard.words ? (
            <div className="border-grey-100 border-t px-5 py-4">
              <UnsavedQuestion words={guard.words} onKeep={guard.keep} onLeave={leave} />
            </div>
          ) : footer ? (
            <div className="border-grey-100 flex flex-col gap-3 border-t px-5 py-4">{footer}</div>
          ) : null}
        </PanelProvider>
      </div>
    </dialog>
  );
}

/**
 * A "Cancelar" inside a panel, in its content or its footer: it closes through the panel's guard, so what was typed is
 * asked about first.
 */
export function PanelCancel({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  const panel = usePanel();
  return (
    <Button variant="text" disabled={disabled} onClick={() => panel?.close()}>
      {children}
    </Button>
  );
}
