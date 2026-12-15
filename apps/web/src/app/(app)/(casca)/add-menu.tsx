"use client";

// "Adicionar" at the top of the logged area (parity CA-101): a new person, and a case opened by hand, the exception;
// each opens its panel over the page; and, to who enters in the firm's open books, a new income, expense or transfer
// (FI-002). Left out of the settings and the setup, as the search is.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";

const HIDDEN = [/^\/settings(?:\/|$)/u, /^\/configurar(?:\/|$)/u];

export function AddMenu({
  icon,
  words,
  books = false,
}: {
  icon: ReactNode;
  words: {
    label: string;
    person: string;
    case: string;
    portfolio: string;
    income?: string;
    expense?: string;
    transfer?: string;
  };
  /** Who enters in the firm's open books sees the books' three. */
  books?: boolean;
}) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  if (HIDDEN.some((pattern) => pattern.test(pathname))) return null;
  const close = () => menu.current?.removeAttribute("open");
  return (
    <details ref={menu} className="relative">
      <summary className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 flex h-10 cursor-pointer list-none items-center gap-2 rounded-md border px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        {icon}
        <span className="hidden sm:inline">{words.label}</span>
        <span className="sr-only sm:hidden">{words.label}</span>
      </summary>
      <div className="border-grey-100 bg-background-paper absolute right-0 z-30 mt-1 flex w-56 flex-col rounded-lg border p-1.5 shadow-lg">
        <Link
          href="/pessoas/nova"
          onClick={close}
          className="text-text-primary hover:bg-grey-25 rounded-md px-3 py-2 text-sm no-underline"
        >
          {words.person}
        </Link>
        <Link
          href="/casos/novo"
          onClick={close}
          className="text-text-primary hover:bg-grey-25 rounded-md px-3 py-2 text-sm no-underline"
        >
          {words.case}
        </Link>
        <Link
          href="/casos/importar"
          onClick={close}
          className="text-text-primary hover:bg-grey-25 rounded-md px-3 py-2 text-sm no-underline"
        >
          {words.portfolio}
        </Link>
        {books
          ? (
              [
                ["receita", words.income],
                ["despesa", words.expense],
                ["transferencia", words.transfer],
              ] as const
            ).map(([kind, label]) => (
              <Link
                key={kind}
                href={`/financeiro/lancamentos/novo?tipo=${kind}`}
                onClick={close}
                className="text-text-primary hover:bg-grey-25 rounded-md px-3 py-2 text-sm no-underline"
              >
                {label}
              </Link>
            ))
          : null}
      </div>
    </details>
  );
}
