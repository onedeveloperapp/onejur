// What the books' part "relatorios" writes (docs/PLANO.md F10; FI-012, FI-070, FI-072, FI-073, FI-075): the closing of
// a month and its reopening, the budget, the invoice the firm issued, the accountant and the package sent to them, each
// through action() and an api command that checks the level, the second factor and the open books again; and the file
// of the entries, which the route of the server writes from what one command answers (it goes on the record).
import { z } from "zod";
import { action, refusalCode } from "../../infra/action.ts";
import { write, type Claims } from "../../infra/db.ts";
import { readExportRows, type ExportRow } from "./views/relatorios.ts";

const uuid = z.string().uuid();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const firstOf = (value: string) => `${value}-01`;

/** Who configures the books closes an ended month whose list is green (FI-072). */
export const closeMonth = action(z.object({ month }), async (input, { tx }) => {
  await tx`select api.fin_month_close(${firstOf(input.month)}::date)`;
  return {};
});

/** Who configures the books reopens a closed month with its reason (FI-072). */
export const reopenMonth = action(
  z.object({ month, reason: z.string().trim().min(3).max(300) }),
  async (input, { tx }) => {
    await tx`select api.fin_month_reopen(${firstOf(input.month)}::date, ${input.reason})`;
    return {};
  },
);

/** Who configures the books says what each category should give in a month and the ones after it (FI-070). */
export const saveBudget = action(
  z.object({
    month,
    months: z.number().int().min(1).max(12),
    rows: z.array(z.object({ category: uuid, cents: z.number().int().min(1).max(999_999_999_999) })).max(200),
  }),
  async (input, { tx }) => {
    const rows = input.rows.map((row) => ({ category_id: row.category, cents: String(row.cents) }));
    const [row] = await tx<{ n: number }[]>`
      select api.fin_budget_save(${firstOf(input.month)}::date, ${tx.json(rows)}::jsonb, ${input.months}) as n`;
    return { categories: row?.n ?? 0 };
  },
);

/** Who enters records the invoice the firm issued for a fee received, with its file when sent (FI-073). */
export const recordInvoice = action(
  z.object({
    entry: uuid,
    number: z.string().trim().min(1).max(40),
    issuedOn: day,
    cents: z.number().int().min(1).max(9_999_999_999_999).nullable(),
    taker: z.string().trim().max(160).optional().default(""),
    code: z.string().trim().max(80).optional().default(""),
    file: uuid.nullable().optional(),
  }),
  async (input, { tx }) => {
    const fields = {
      number: input.number,
      issued_on: input.issuedOn,
      cents: input.cents === null ? "" : String(input.cents),
      taker: input.taker,
      code: input.code,
      file_id: input.file ?? "",
    };
    await tx`select api.fin_invoice_record(${input.entry}::uuid, ${tx.json(fields)}::jsonb)`;
    return {};
  },
);

/** Who enters asks OneJur to read the PDF or the photo of the invoice the firm issued of a fee (FI-073). */
export const readInvoice = action(z.object({ entry: uuid, file: uuid }), async (input, { tx }) => {
  const [row] = await tx<
    { id: string }[]
  >`select api.fin_invoice_read(${input.entry}::uuid, ${input.file}::uuid) as id`;
  return { reading: row?.id ?? null };
});

/** Who configures the books registers the accountant (FI-075). */
export const saveAccountant = action(
  z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().max(254),
    office: z.string().trim().max(120).optional().default(""),
    crc: z.string().trim().max(20).optional().default(""),
  }),
  async (input, { tx }) => {
    await tx`select api.fin_accountant_save(${tx.json(input)}::jsonb)`;
    return {};
  },
);

/** Who configures the books takes the accountant out (FI-075). */
export const removeAccountant = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.fin_accountant_remove()`;
  return {};
});

/** Who enters sends the month's package to the accountant: the worker writes it and sends it (FI-075). */
export const sendPackage = action(z.object({ month }), async (input, { tx }) => {
  const [row] = await tx<{ v: { email: string } }[]>`select api.fin_package_send(${firstOf(input.month)}::date) as v`;
  return { email: row?.v.email ?? null };
});

export const EXPORT_FORMATS = ["xlsx", "pdf"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/**
 * The entries of a view, whole, for the file the route writes (FI-012): one command, which checks the level, the
 * second factor and the day's limit, and puts the format and how many on the record. A refusal is its code.
 */
export async function exportEntries(
  claims: Claims,
  input: { view: string; query: string | null; format: ExportFormat },
): Promise<{ ok: true; rows: ExportRow[] } | { ok: false; code: string }> {
  try {
    const { result } = await write(claims, async (tx) => {
      const [row] = await tx<{ v: unknown }[]>`
        select api.fin_entries_export(${input.view}, ${input.query}, ${input.format}) as v`;
      return readExportRows(row?.v);
    });
    return result ? { ok: true, rows: result } : { ok: false, code: "failed" };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}
