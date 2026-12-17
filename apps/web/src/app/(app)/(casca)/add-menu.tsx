"use client";

// "Adicionar" at the top of the logged area (parity CA-101; the product rule "every registration opens in a panel at
// the side"): by group, only what this person may add, each opening its panel over the page. Pessoas: a new person.
// Casos: the portfolio brought from another system, only to who may import it (the rule of import_view: a partner, a
// lawyer, the control), and a case opened by hand, said as the exception it is, since OneJur opens the cases.
// Financeiro, to who enters in the firm's open books: a new income, expense, transfer or bill (FI-002). A task, a
// deadline and a hearing join once each has an address of its own that opens its panel. Left out of the settings and
// wherever a setup is on screen, as the search is; it closes on a press outside, on Escape, on a choice and on another
// page.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { MenuButton } from "../../../ui/menu-button.tsx";
import { useSetupShown } from "../../../ui/setup-shown.tsx";

const HIDDEN = [/^\/settings(?:\/|$)/u];

export interface AddWords {
  label: string;
  person: string;
  case: string;
  /** "O OneJur abre os casos sozinho. À mão, só a exceção." */
  caseNote: string;
  /** Only to who may import the portfolio. */
  portfolio?: string;
  groups: { people: string; cases: string; books: string };
  income?: string;
  expense?: string;
  transfer?: string;
  bill?: string;
}

const ITEM =
  "text-text-primary hover:bg-grey-25 hover:text-text-primary flex flex-col rounded-md px-3 py-2 text-sm no-underline";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col py-1 first:pt-0 last:pb-0">
      <span aria-hidden className="text-text-muted px-3 pt-1 pb-0.5 text-xs font-semibold">
        {title}
      </span>
      {children}
    </div>
  );
}

export function AddMenu({
  icon,
  words,
  books = false,
}: {
  icon: ReactNode;
  words: AddWords;
  /** Who enters in the firm's open books sees the books' entries. */
  books?: boolean;
}) {
  const pathname = usePathname();
  const { shown } = useSetupShown();
  if (shown || HIDDEN.some((pattern) => pattern.test(pathname))) return null;
  const bookItems = (
    [
      ["/financeiro/lancamentos/novo?tipo=receita", words.income],
      ["/financeiro/lancamentos/novo?tipo=despesa", words.expense],
      ["/financeiro/lancamentos/novo?tipo=transferencia", words.transfer],
      ["/financeiro/contas/nova?tipo=pagar", words.bill],
    ] satisfies [string, string | undefined][]
  ).flatMap(([href, label]) => (label ? [{ href, label }] : []));
  return (
    <MenuButton
      trigger={
        <>
          {icon}
          <span className="hidden sm:inline">{words.label}</span>
          <span className="sr-only sm:hidden">{words.label}</span>
        </>
      }
      buttonClassName="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 h-11 gap-2 rounded-md border px-3 text-sm font-semibold"
      panelClassName="divide-grey-100 right-0 mt-1 w-64 divide-y p-1.5"
    >
      <Group title={words.groups.people}>
        <Link href="/pessoas/nova" className={ITEM}>
          {words.person}
        </Link>
      </Group>
      <Group title={words.groups.cases}>
        {words.portfolio ? (
          <Link href="/casos/importar" className={ITEM}>
            {words.portfolio}
          </Link>
        ) : null}
        <Link href="/casos/novo" className={ITEM}>
          <span>{words.case}</span>
          <span className="text-text-muted text-xs">{words.caseNote}</span>
        </Link>
      </Group>
      {books && bookItems.length > 0 ? (
        <Group title={words.groups.books}>
          {bookItems.map(({ href, label }) => (
            <Link key={href} href={href} className={ITEM}>
              {label}
            </Link>
          ))}
        </Group>
      ) : null}
    </MenuButton>
  );
}
