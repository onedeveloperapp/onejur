/**
 * The invoice the firm issued, read by OneJur from its PDF or its photo (parity FI-073; ONE's
 * lib/finance/invoice-reading.ts, carried; task `financeiro.nota.leitura`): its number, the day it was issued, its
 * value, its taker and its code of verification, kept only as far as the form's checks hold. The reading decides
 * nothing: who enters in the books checks what was read and records the invoice against the fee it is of, and the form
 * says whether the value read is the fee's. OneJur issues no invoice and keeps no certificate. Pure.
 */

export const INVOICE_TASK = "financeiro.nota.leitura";

export interface InvoiceRead {
  /** It is an invoice of services, by the model's word. */
  isInvoice: boolean;
  number: string;
  /** The day it was issued, never one still to come. */
  issuedOn: string;
  /** The value of the services, in cents; 0 when nothing was read. */
  cents: number;
  taker: string;
  code: string;
  /** What the person should check, in a sentence of OneJur's, with no dash and no exclamation mark. */
  note: string;
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, most) : "";

/** A day of the calendar from 2000 on, not after `today`, or "". */
function dayOf(value: unknown, today: string): string {
  const day = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return "";
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return "";
  return day >= "2000-01-01" && day <= today ? day : "";
}

/** The answer of the reading, as the form takes it. */
export function invoiceReadingOf(raw: unknown, today: string): InvoiceRead {
  const answer = record(raw);
  const cents = typeof answer.valor_centavos === "number" ? Math.trunc(answer.valor_centavos) : 0;
  // An invoice's number is its figures and letters as printed; a dot or a space between them stays out.
  const number = text(answer.numero, 60)
    .replace(/[^0-9A-Za-z/-]/gu, "")
    .slice(0, 40);
  const taker = text(answer.tomador, 160);
  const code = text(answer.codigo_verificacao, 80);
  return {
    isInvoice: answer.e_nota_de_servico === true,
    number,
    issuedOn: dayOf(answer.data_emissao, today),
    cents: cents > 0 && cents <= 999_999_999_999 ? cents : 0,
    taker: taker.length >= 2 ? taker : "",
    code: code.length >= 2 ? code : "",
    note: text(answer.observacoes, 300)
      .replace(/\s*[–—]\s*/gu, ", ")
      .replace(/!/gu, "."),
  };
}

/** Whether the value read is the fee's: null when no value was read. */
export const invoiceMatches = (read: Pick<InvoiceRead, "cents">, feeCents: number): boolean | null =>
  read.cents > 0 ? read.cents === feeCents : null;
