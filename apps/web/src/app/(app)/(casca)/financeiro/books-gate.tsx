// One gate for every page and panel of the books (the review of 2026-12-17, financeiro-5 and -6): who does not read the
// books reads whose they are, with the lock, never "could not read" and a retry that can only fail again; books not
// opened yet are one state, "Abrir o financeiro" for who configures them and whose they are for the others; a panel
// that writes says the level it needs. Nothing of the books (a number, a view, an export) is drawn behind the gate.
import { CurrencyCircleDollarIcon, LockSimpleIcon } from "@phosphor-icons/react/ssr";
import {
  configuresBooks,
  financeiroWords as t,
  operatesBooks,
  readsBooks,
} from "../../../../domains/financeiro/index.ts";
import type { Viewer } from "../../../../infra/db.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";

export type BooksGateState = "locked" | "closed" | "read_only";

/**
 * Where the person stands before the books: null when the page or panel may draw them. `need` is what the place asks:
 * reading them (a page), entering in them (a panel that writes) or configuring them.
 */
export function booksGate(
  viewer: Pick<Viewer, "books" | "books_open">,
  need: "reads" | "operates" | "configures" = "reads",
): BooksGateState | null {
  if (!readsBooks(viewer.books)) return "locked";
  if (viewer.books_open !== true) return "closed";
  if (need === "operates" && !operatesBooks(viewer.books)) return "read_only";
  if (need === "configures" && !configuresBooks(viewer.books)) return "read_only";
  return null;
}

export function BooksGate({
  state,
  viewer,
  panel = false,
}: {
  state: BooksGateState;
  viewer: Pick<Viewer, "books">;
  /** Inside a side panel: no card around it. */
  panel?: boolean;
}) {
  const body =
    state === "locked" ? (
      <EmptyState icon={<LockSimpleIcon size={32} />} title={t("gate.costs_title")} line={t("gate.costs_line")} />
    ) : state === "read_only" ? (
      <EmptyState icon={<LockSimpleIcon size={32} />} title={t("gate.read_only_title")} line={t("error.not_allowed")} />
    ) : (
      <EmptyState
        icon={<CurrencyCircleDollarIcon size={32} />}
        title={t("gate.closed_title")}
        line={configuresBooks(viewer.books) ? t("gate.closed_line") : t("gate.other_line")}
        action={
          configuresBooks(viewer.books) ? (
            <ButtonLink href="/financeiro" variant="outline" size="sm">
              {t("gate.open_action")}
            </ButtonLink>
          ) : null
        }
      />
    );
  return panel ? body : <Card>{body}</Card>;
}
