"use client";

// The menu of the frame (docs/PLANO.md 4.6). On a computer, the column on the left, its list scrolling on a short
// screen while the brand stays on top and what closes it (the plan) stays at its foot. On a phone, a button with the
// name of the page the person is on opens the list with every name, over the page from the left, closing on a choice,
// on Escape and on a press beside it: a strip of fifteen names showed three and never the page the person was on. On
// the setup's own route, the step in place of the list and of its foot (the product rule "never divert attention from
// a setup"); the setup's end gives the list back.
import { ListIcon, XIcon } from "@phosphor-icons/react/ssr";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fillTemplate } from "./fill-template.ts";
import { useSetupShown } from "./setup-shown.tsx";

export interface ShellNavWords {
  /** "Menu": the menu's name, and the button's before the page's. */
  menu: string;
  /** "Fechar o menu" */
  close: string;
  /** "Configuração" */
  setup: string;
  /** "Passo {current} de {total}" */
  step: string;
}

/** An address that opens over the page (the drawer of what waits): the page under it is still the one the person is on. */
const OVER = /^\/espera(?:\/|$)/u;

const within = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function ShellNav({
  brand,
  pages,
  foot,
  words,
  children,
}: {
  brand: ReactNode;
  /** The menu's pages by their names, so the phone's button names the page the person is on. */
  pages: readonly { href: string; label: string }[];
  /** What closes the menu on a computer and in the phone's list (the plan's indicator). */
  foot?: ReactNode;
  words: ShellNavWords;
  /** The menu's items (`<li>`). */
  children: ReactNode;
}) {
  const { onRoute, step } = useSetupShown();
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const path = usePathname();

  // The name of the page the person is on, the menu's deepest page that holds it; under a panel, the page under it.
  const [page, setPage] = useState(path);
  if (!OVER.test(path) && page !== path) setPage(path);
  const here =
    pages
      .filter((item) => within(page, item.href.split("?")[0] ?? item.href))
      .sort((a, b) => b.href.length - a.href.length)[0]?.label ?? null;

  // Another page reached closes the phone's list.
  useEffect(() => {
    if (dialog.current?.open) dialog.current.close();
  }, [path]);

  const open = () => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    // The person lands on the page they are on, else on the first name.
    (d.querySelector<HTMLElement>('a[aria-current="page"]') ?? d.querySelector<HTMLElement>("a"))?.focus();
  };
  const close = () => dialog.current?.close();

  if (onRoute) {
    return (
      <nav
        aria-label={words.menu}
        className="border-grey-100 bg-background-paper flex shrink-0 flex-col gap-3 border-b px-4 py-3 md:sticky md:top-0 md:h-dvh md:w-60 md:gap-5 md:border-r md:border-b-0 md:py-6"
      >
        <div className="px-2">{brand}</div>
        <p className="bg-primary-tint hidden flex-col gap-0.5 rounded-md px-3 py-3 md:flex">
          <span className="text-text-primary text-sm font-bold">{words.setup}</span>
          {step ? (
            <>
              <span className="text-text-muted text-xs">
                {fillTemplate(words.step, { current: step.current, total: step.total })}
              </span>
              <span className="text-text-primary text-sm font-semibold">{step.label}</span>
            </>
          ) : null}
        </p>
      </nav>
    );
  }

  return (
    <nav
      aria-label={words.menu}
      className="border-grey-100 bg-background-paper flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:items-stretch md:justify-start md:gap-5 md:border-r md:border-b-0 md:py-6"
    >
      <div className="shrink-0 px-2">{brand}</div>
      <ul className="-mx-1 hidden min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1 md:flex">{children}</ul>
      {foot ? <div className="hidden shrink-0 md:block">{foot}</div> : null}

      <button
        ref={toggle}
        type="button"
        aria-haspopup="dialog"
        onClick={open}
        className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 flex h-11 min-w-0 items-center gap-2 rounded-md border px-3 text-sm font-semibold md:hidden"
      >
        <ListIcon size={20} aria-hidden className="shrink-0" />
        <span className="sr-only">{words.menu}: </span>
        <span className="truncate">{here ?? words.menu}</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={words.menu}
        onClose={() => toggle.current?.focus()}
        onClick={(event) => {
          // A press on the veil beside the list, or a choice in it, closes it.
          if (event.target === dialog.current || (event.target as HTMLElement).closest("a")) close();
        }}
        className="bg-background-paper text-text-primary backdrop:bg-background-deep/50 fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] p-0 shadow-lg md:hidden"
      >
        <div className="flex h-full flex-col gap-3 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="px-2">{brand}</div>
            <button
              type="button"
              onClick={close}
              aria-label={words.close}
              className="text-text-primary hover:bg-grey-25 inline-flex size-11 cursor-pointer items-center justify-center rounded-md"
            >
              <XIcon size={20} aria-hidden />
            </button>
          </div>
          <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1">{children}</ul>
          {foot ? <div className="shrink-0">{foot}</div> : null}
        </div>
      </dialog>
    </nav>
  );
}
