"use client";

// The site's bar (parity SP-011): on the home it starts on the deep band and, after a little scroll, floats as a deep
// bar of rounded corners that never changes height; on every other page a light translucent bar. On a phone the links
// open in a dialog. The links and the words come from the server: this island carries no catalog.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { buttonClass } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";

const FLOAT_AFTER = 24;
const ON_DEEP = "text-text-contrast/85 hover:text-text-contrast hover:bg-text-contrast/10";

export interface BarLink {
  href: string;
  label: string;
}

export function HeaderBar({
  logo,
  logoDeep,
  links,
  signIn,
  primary,
  words,
}: {
  logo: ReactNode;
  logoDeep: ReactNode;
  links: readonly BarLink[];
  signIn: BarLink;
  primary: BarLink;
  words: { home: string; open: string; close: string; nav: string };
}) {
  const deep = usePathname() === "/";
  const [floating, setFloating] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!deep) return undefined;
    const update = () => setFloating(window.scrollY > FLOAT_AFTER);
    const first = window.setTimeout(update, 0);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("scroll", update);
    };
  }, [deep]);
  const link = "rounded-md px-3 py-2 text-sm font-semibold no-underline";
  return (
    <header
      className={cn(
        "sticky top-0 z-30 w-full",
        deep
          ? cn("motion-safe:transition-colors", floating ? "bg-transparent" : "bg-background-deep")
          : "bg-background-paper/85 border-grey-100 border-b backdrop-blur-md",
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-[var(--container-max)] items-center px-[var(--container-px)] md:h-20">
        <div
          className={cn(
            "flex h-12 w-full items-center justify-between md:h-14",
            deep && "rounded-2xl border px-3 motion-safe:transition-[background-color,border-color] md:px-4",
            deep && (floating ? "bg-background-deep border-text-contrast/10 shadow-lg" : "border-transparent"),
          )}
        >
          <Link href="/" aria-label={words.home} className="flex items-center no-underline">
            {deep ? logoDeep : logo}
          </Link>
          <nav aria-label={words.nav} className="hidden items-center gap-1 md:flex">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(link, deep ? ON_DEEP : "text-text-primary hover:bg-grey-25")}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <Link href={signIn.href} className={cn(link, deep ? ON_DEEP : "text-text-primary hover:bg-grey-25")}>
              {signIn.label}
            </Link>
            <Link href={primary.href} className={buttonClass("primary", "md", "no-underline")}>
              {primary.label}
            </Link>
          </div>
          <button
            type="button"
            aria-label={words.open}
            onClick={() => dialog.current?.showModal()}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-md md:hidden",
              deep ? ON_DEEP : "text-text-primary",
            )}
          >
            <span aria-hidden className="flex flex-col gap-1.5">
              <span className="block h-0.5 w-5 rounded bg-current" />
              <span className="block h-0.5 w-5 rounded bg-current" />
              <span className="block h-0.5 w-5 rounded bg-current" />
            </span>
          </button>
        </div>
      </div>
      <dialog
        ref={dialog}
        className="bg-background-paper m-0 ml-auto h-dvh max-h-none w-72 max-w-[85vw] p-4 backdrop:bg-black/40"
        aria-label={words.nav}
      >
        <div className="flex items-center justify-between">
          {logo}
          <button
            type="button"
            aria-label={words.close}
            onClick={() => dialog.current?.close()}
            className="text-text-primary inline-flex size-11 items-center justify-center rounded-md text-2xl"
          >
            <span aria-hidden>×</span>
          </button>
        </div>
        <ul className="mt-4 flex flex-col gap-1">
          {[...links, signIn].map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => dialog.current?.close()}
                className="text-text-primary hover:bg-grey-25 block rounded-md px-3 py-3 text-base font-semibold no-underline"
              >
                {item.label}
              </Link>
            </li>
          ))}
          <li className="pt-2">
            <Link
              href={primary.href}
              onClick={() => dialog.current?.close()}
              className={buttonClass("primary", "md", "flex w-full no-underline")}
            >
              {primary.label}
            </Link>
          </li>
        </ul>
      </dialog>
    </header>
  );
}
