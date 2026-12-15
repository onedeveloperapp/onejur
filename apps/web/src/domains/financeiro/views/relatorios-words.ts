// The words of the books' reports for what leaves the screen (docs/PLANO.md F10; FI-012, FI-074, FI-075): the sheets
// of the accountant's package and the file of the entries, said on the server or in the worker from the domain's
// catalog, and handed to the pure writers (views/relatorios.ts) and to the islands that write in the browser.
import { DRE_ORDER, FLOW_ORDER, type ExportWords, type PackageWords } from "./relatorios.ts";
import { refusals, t, template, type FinanceiroKey } from "./words.ts";

/** A text whose {values} the writer fills, with the product's name in place. */
const kept = (key: FinanceiroKey): string => template(key) ?? key;

const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "novembro de 2026" of "2026-11-01". */
export const monthSaid = (month: string): string => MONTH.format(new Date(`${month.slice(0, 7)}-15T12:00:00Z`));

const KINDS = ["income", "expense", "client_money", "partner", "transfer"] as const;

const kinds = (): Record<string, string> => Object.fromEntries(KINDS.map((kind) => [kind, t(`entry.kind.${kind}`)]));

export function packageWords(): PackageWords {
  return {
    dreSheet: t("rel.package.sheet_dre"),
    dfcSheet: t("rel.package.sheet_dfc"),
    movementSheet: t("rel.package.sheet_movement"),
    invoicesSheet: t("rel.package.sheet_invoices"),
    aboutSheet: t("rel.package.sheet_about"),
    managerial: t("rel.managerial"),
    aboutLine: kept("rel.package.about_line"),
    columns: {
      line: t("rel.col.line"),
      month: t("rel.col.month"),
      day: t("rel.col.day"),
      account: t("rel.col.account"),
      kind: t("rel.col.kind"),
      category: t("rel.col.category"),
      center: t("rel.col.center"),
      value: t("rel.col.value"),
      case: t("rel.col.case"),
      byOne: t("rel.col.by_one"),
      competence: t("rel.col.competence"),
      invoice: t("rel.col.invoice"),
    },
    lines: {
      ...(Object.fromEntries(DRE_ORDER.map((line) => [line, t(`rel.dre.${line}`)])) as Record<
        (typeof DRE_ORDER)[number],
        string
      >),
      losses: t("rel.dre.losses"),
      result: t("rel.dre.result"),
      distribution: t("rel.dre.distribution"),
    },
    flows: Object.fromEntries(FLOW_ORDER.map((line) => [line, t(`rel.flow.${line}`)])) as PackageWords["flows"],
    kinds: kinds(),
    noCenter: t("rel.no_center"),
    noCase: t("rel.no_case"),
    yes: t("rel.yes"),
  };
}

export function exportWords(): ExportWords {
  return {
    title: t("rel.export.title"),
    managerial: t("rel.managerial"),
    countLine: kept("rel.export.count"),
    columns: {
      day: t("rel.col.day"),
      kind: t("rel.col.kind"),
      account: t("rel.col.account"),
      category: t("rel.col.category"),
      center: t("rel.col.center"),
      counterparty: t("rel.col.counterparty"),
      description: t("rel.col.description"),
      case: t("rel.col.case"),
      value: t("rel.col.value"),
      madeBy: t("rel.col.made_by"),
      state: t("rel.col.state"),
    },
    kinds: kinds(),
    byOne: t("rel.export.by_one"),
    byPerson: t("rel.export.by_person"),
    inForce: t("rel.export.in_force"),
    cancelled: kept("rel.export.cancelled"),
  };
}

/** The words of the island that takes the entries of a view as a file (FI-012), on the entries' page. */
export function exportIslandWords(): {
  excel: string;
  pdf: string;
  working: string;
  done: string;
  failed: string;
  errors: Record<string, string>;
} {
  return {
    excel: t("rel.export.excel"),
    pdf: t("rel.export.pdf"),
    working: t("rel.export.working"),
    done: t("rel.export.done"),
    failed: t("error.failed"),
    errors: refusals(),
  };
}

/** The client's state the books write (FI-082), for Pessoas and the conversation's card: never the value. */
export function clientOverdueWords(day: string | null): { chip: string; hint: string | null; toBooks: string } {
  return {
    chip: t("rel.client.overdue"),
    hint: day ? t("rel.client.overdue_hint", { day }) : null,
    toBooks: t("rel.client.to_books"),
  };
}
