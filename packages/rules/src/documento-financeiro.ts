/**
 * A document of the books read by OneJur into a form (docs/PLANO.md 4.7, F10; parity FI-010, FI-024; ONE's
 * lib/finance/documents.ts, carried as it was): a bill to pay or to receive (the boleto, the utility bill, the invoice,
 * a court's guide, the DAS, the DARF, the ISS, the payslip, the FGTS guide) or the receipt of an entry. The task only
 * says what the document says; this rule keeps what passes the form's own checks, so a value, a day or a typed line that
 * is not one never reaches a field, and says what it left out. A typed line that checks has the last word on the value
 * and the due day, as the panel's own reading of a line has; one that does not check is left out and said. Pure.
 */
import { readBoleto } from "@onejur/rules/boleto";

export const FINANCE_DOCUMENT_TASK = "financeiro.documento.leitura";

export const FINANCE_DOCUMENT_KINDS = [
  "boleto",
  "conta_consumo",
  "nota_fiscal",
  "recibo",
  "guia_custas",
  "das",
  "darf",
  "iss",
  "holerite",
  "guia_fgts",
  "comprovante_pagamento",
  "outro",
] as const;
export type FinanceDocumentKind = (typeof FINANCE_DOCUMENT_KINDS)[number];

export interface DocumentCategory {
  id: string;
  name: string;
}

/** What a reading of the books is for: the way of the money and whether it fills a bill or an entry. */
export interface FinanceDocumentContext {
  direction: "pay" | "receive";
  target: "bill" | "entry";
  /** The categories of the firm's chart that serve, in the order the model numbers them from 1. */
  categories: DocumentCategory[];
}

/** The context as the database keeps it on the reading; anything unreadable leaves the categories out. */
export function financeDocumentContextOf(raw: unknown): FinanceDocumentContext {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const categories = Array.isArray(value.categories)
    ? value.categories.flatMap((item): DocumentCategory[] => {
        const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
        return typeof row.id === "string" && typeof row.name === "string" ? [{ id: row.id, name: row.name }] : [];
      })
    : [];
  return {
    direction: value.direction === "receive" ? "receive" : "pay",
    target: value.target === "entry" ? "entry" : "bill",
    categories: categories.slice(0, 80),
  };
}

/** What the model is told beside the file: the way of the money, what the document is for, and the chart by number. */
export function financeDocumentBriefing(context: FinanceDocumentContext): string {
  const way =
    context.target === "entry"
      ? "É o comprovante de um lançamento já feito"
      : context.direction === "pay"
        ? "É uma conta a pagar"
        : "É uma conta a receber";
  const chart = context.categories.map((category, at) => `${at + 1}. ${category.name}`).join("\n");
  const money = context.direction === "pay" ? "dinheiro que sai do escritório" : "dinheiro que entra no escritório";
  return `${way}, ${money}.\n\nCategorias do plano de contas que servem:\n${chart || "(nenhuma)"}`;
}

export interface FinanceDocumentRead {
  kind: FinanceDocumentKind;
  legible: boolean;
  counterparty: string | null;
  cents: number | null;
  dueOn: string | null;
  /** The month, as YYYY-MM. */
  competence: string | null;
  paidOn: string | null;
  /** The digits of a typed line that checks, and its barcode; null when there is none or it does not check. */
  typedLine: string | null;
  barcode: string | null;
  /** The document had a line, and it did not check: the person types it, or leaves it out. */
  lineFailed: boolean;
  /** The value the model read differs from the one the line says (the line's is kept). */
  valueFromLine: boolean;
  description: string | null;
  categoryId: string | null;
  notes: string | null;
  /** What the model said and failed the form's checks, left out: cents, dueOn, competence, paidOn. */
  dropped: string[];
}

const text = (value: unknown, most: number): string | null => {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/gu, " ").trim();
  return clean ? clean.slice(0, most) : null;
};

/** The model's own sentence in the words a screen writes: no dash, no exclamation. */
const plain = (value: string | null): string | null =>
  value
    ? value
        .replace(/\s*[—–]\s*/gu, ", ")
        .replace(/!+/gu, ".")
        .replace(/\s+/gu, " ")
        .trim() || null
    : null;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;
const MONTH = /^(\d{4})-(\d{2})$/u;

/** A day of the calendar within five years of today, else null. */
function dayOf(value: unknown, today: string): string | null {
  if (typeof value !== "string") return null;
  const match = DAY.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return Math.abs(year - Number(today.slice(0, 4))) <= 5 ? match[0] : null;
}

function monthOf(value: unknown, today: string): string | null {
  if (typeof value !== "string") return null;
  const match = MONTH.exec(value.trim());
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return Math.abs(Number(match[1]) - Number(today.slice(0, 4))) <= 5 ? match[0] : null;
}

/** The answer of financeiro.documento.leitura, read for the form by the rule. */
export function financeDocumentReadingOf(
  raw: unknown,
  context: Pick<FinanceDocumentContext, "categories">,
  today: string,
): FinanceDocumentRead {
  const output = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const dropped: string[] = [];
  const kind = FINANCE_DOCUMENT_KINDS.find((known) => known === output.tipo) ?? "outro";

  let cents: number | null = null;
  const said = output.valor_centavos;
  if (typeof said === "number" && Number.isInteger(said) && said > 0 && said < 1_000_000_000_000) cents = said;
  else if (said !== 0 && said !== undefined && said !== null) dropped.push("cents");

  let dueOn = dayOf(output.vencimento, today);
  if (!dueOn && text(output.vencimento, 20)) dropped.push("dueOn");
  const competence = monthOf(output.competencia, today);
  if (!competence && text(output.competencia, 20)) dropped.push("competence");
  const paidOn = dayOf(output.data_pagamento, today);
  if (!paidOn && text(output.data_pagamento, 20)) dropped.push("paidOn");

  let typedLine: string | null = null;
  let barcode: string | null = null;
  let lineFailed = false;
  let valueFromLine = false;
  const digits = typeof output.linha_digitavel === "string" ? output.linha_digitavel.replace(/\D/gu, "") : "";
  if (digits.length > 0) {
    const read = digits.length >= 44 ? readBoleto(digits, today) : null;
    if (read?.ok) {
      typedLine = digits.length === 47 || digits.length === 48 ? digits : null;
      barcode = read.boleto.barcode;
      if (read.boleto.cents) {
        valueFromLine = cents !== null && cents !== read.boleto.cents;
        cents = read.boleto.cents;
      }
      if (read.boleto.dueOn) dueOn = read.boleto.dueOn;
    } else lineFailed = true;
  }

  const position = output.categoria;
  const category =
    typeof position === "number" && Number.isInteger(position) && position >= 1
      ? (context.categories[position - 1] ?? null)
      : null;

  return {
    kind,
    legible: output.legivel !== false,
    counterparty: text(output.favorecido, 120),
    cents,
    dueOn,
    competence,
    paidOn,
    typedLine,
    barcode,
    lineFailed,
    valueFromLine,
    description: plain(text(output.descricao, 300)),
    categoryId: category?.id ?? null,
    notes: plain(text(output.observacoes, 300)),
    dropped,
  };
}
