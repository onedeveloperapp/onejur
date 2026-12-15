// What the books' part "contas" reads (docs/PLANO.md F10; FI-029 to FI-036): the bills of a view a page at a time
// with the counts of every view and the numbers, one bill for its panels, and how the client pays the firm. Every read
// is one transaction through the db module, under the books' level.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type { BooksRegisters } from "./views/types.ts";
import {
  BILL_VIEWS,
  type BillCounts,
  type BillDetail,
  type BillNumbers,
  type BillOrder,
  type BillRow,
  type BillView,
  type PaymentInfo,
} from "./views/contas-tipos.ts";

export interface BillsQuery {
  view: BillView;
  query: string | null;
  order: BillOrder;
  page: number;
  size: number;
}

/** The bills of a view, a page at a time, with how many each view holds under the same search, and the numbers. */
export async function readBills(
  claims: Claims,
  q: BillsQuery,
): Promise<{ viewer: Viewer; rows: BillRow[]; counts: BillCounts; numbers: BillNumbers | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<BillRow[]>`select * from api.fin_bills(${q.view}, ${q.query}, ${q.order}, ${q.page}, ${q.size})`,
        tx<Record<BillView, string>[]>`select * from api.fin_bill_counts(${q.query})`,
        tx<{ v: BillNumbers | null }[]>`select api.fin_bill_numbers() as v`,
      ] as const,
  );
  const raw = results[1][0];
  const counts = Object.fromEntries(BILL_VIEWS.map((v) => [v, Number(raw?.[v] ?? 0)])) as BillCounts;
  return { viewer, rows: results[0], counts, numbers: results[2][0]?.v ?? null };
}

/** One bill with its payments and its reminders, and the registers its panels offer. */
export async function readBill(
  claims: Claims,
  id: string,
): Promise<{ viewer: Viewer; bill: BillDetail | null; registers: BooksRegisters | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: BillDetail | null }[]>`select api.fin_bill(${id}::uuid) as v`,
        tx<{ v: BooksRegisters | null }[]>`select api.fin_registers() as v`,
      ] as const,
  );
  return { viewer, bill: results[0][0]?.v ?? null, registers: results[1][0]?.v ?? null };
}

/** How the firm's client pays it and whether its reminders are on (the settings' card and the reminders' line). */
export async function readPaymentInfo(claims: Claims): Promise<{ viewer: Viewer; info: PaymentInfo | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: PaymentInfo | null }[]>`select api.fin_payment_info() as v`] as const,
  );
  return { viewer, info: results[0][0]?.v ?? null };
}
