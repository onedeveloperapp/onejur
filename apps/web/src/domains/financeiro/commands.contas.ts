// What the books' part "contas" writes (docs/PLANO.md F10; FI-010, FI-023 to FI-036): the bills by hand, their
// payments with the fine and the interest apart, their renegotiation, cancellation and write-off, whom a bill reminds,
// how the client pays the firm, the reminders' switch, OneJur's series stopped, the old bills brought and undone, and a
// document of the books read by OneJur. Each through action() and an api command that checks the level, the second
// factor and the open books again; a rule that decides runs here (encargos-v1: the contract's split of what a payment
// paid above a fee of a case).
import { contractSplit } from "@onejur/rules/encargos";
import { z } from "zod";
import { action } from "../../infra/action.ts";

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const reason = z.string().trim().min(3).max(300);
const cents = z.number().int().min(1).max(9_999_999_999_999);
const text = (most: number) => z.string().trim().max(most).optional().default("");

export const billFields = z.object({
  direction: z.enum(["pay", "receive"]),
  counterparty: text(120),
  description: text(300),
  category_id: uuid.nullable().optional(),
  cost_center_id: uuid.nullable().optional(),
  case_id: uuid.nullable().optional(),
  person_id: uuid.nullable().optional(),
  cents,
  due_on: day,
  competence_on: day.nullable().optional(),
  typed_line: z
    .string()
    .regex(/^[0-9]{47,48}$/u)
    .nullable()
    .optional(),
  barcode: z
    .string()
    .regex(/^[0-9]{44}$/u)
    .nullable()
    .optional(),
  file_id: uuid.nullable().optional(),
  repeat: z.number().int().min(1).max(120).optional().default(1),
});

/** A bill written by hand (from its document, its typed line or typed), or edited while nothing of it was paid. */
export const saveBill = action(z.object({ id: uuid.nullable(), fields: billFields }), async (input, { tx }) => {
  const fields = { ...input.fields, cents: String(input.fields.cents), repeat: String(input.fields.repeat) };
  const [row] = await tx<{ v: { ids: string[] } }[]>`
    select api.fin_bill_save(${input.id}::uuid, ${tx.json(fields as never)}::jsonb) as v`;
  return { ids: row?.v.ids ?? [] };
});

/**
 * A bill paid or received by hand: the whole rest, a part, or a part with the rest let go. What came above it is the
 * fine and the interest the person said; with none said, a fee of a case is split by its fee contract (encargos-v1),
 * said as OneJur's.
 */
export const payBill = action(
  z.object({
    bill: uuid,
    account_id: uuid,
    paid_on: day,
    cents,
    way: z.enum(["whole", "part", "discount"]),
    category_id: uuid.nullable().optional(),
    fine_cents: z.number().int().min(0).max(9_999_999_999_999).nullable().optional(),
    interest_cents: z.number().int().min(0).max(9_999_999_999_999).nullable().optional(),
  }),
  async (input, { tx }) => {
    let fine = input.fine_cents ?? null;
    let interest = input.interest_cents ?? null;
    let splitBy: "person" | "contract" | null = fine !== null || interest !== null ? "person" : null;
    if (splitBy === "person") {
      fine ??= 0;
      interest ??= 0;
    } else if (input.way === "whole") {
      const [terms] = await tx<{ rest: string; fine: string | null; interest: string | null }[]>`
        select b.cents - b.paid_cents as rest, f.late_fine_percent as fine, f.late_interest_percent as interest
        from fin.bills b
        left join fin.case_finance f on f.case_id = b.case_id and b.source in ('fees', 'act')
        where b.id = ${input.bill}`;
      const rest = Number(terms?.rest ?? 0);
      const split =
        terms && terms.fine !== null
          ? contractSplit(rest, input.cents - rest, {
              finePercent: Number(terms.fine),
              interestPercent: Number(terms.interest ?? 0),
            })
          : null;
      if (split) {
        fine = split.fineCents;
        interest = split.interestCents;
        splitBy = "contract";
      }
    }
    const fields = {
      account_id: input.account_id,
      paid_on: input.paid_on,
      cents: String(input.cents),
      way: input.way,
      category_id: input.category_id ?? null,
      fine_cents: fine === null ? null : String(fine),
      interest_cents: interest === null ? null : String(interest),
      split_by: splitBy,
    };
    const [row] = await tx<{ v: { payment: string; entry: string } }[]>`
      select api.fin_bill_pay(${input.bill}::uuid, ${tx.json(fields as never)}::jsonb) as v`;
    return { payment: row?.v.payment ?? null, split: splitBy };
  },
);

/** "Separar multa e juros": how much of what came above a bill was fine and how much interest, said after. */
export const splitPayment = action(
  z.object({
    payment: uuid,
    fine: z.number().int().min(0).max(9_999_999_999_999),
    interest: z.number().int().min(0).max(9_999_999_999_999),
  }),
  async (input, { tx }) => {
    await tx`select api.fin_payment_split(${input.payment}::uuid, ${input.fine}::bigint, ${input.interest}::bigint)`;
    return {};
  },
);

/** What is still owed of a bill in parts that add up to it, the bill kept as renegotiated. */
export const renegotiateBill = action(
  z.object({
    bill: uuid,
    parts: z
      .array(z.object({ cents, due_on: day }))
      .min(2)
      .max(120),
    reason,
  }),
  async (input, { tx }) => {
    const parts = input.parts.map((part) => ({ cents: String(part.cents), due_on: part.due_on }));
    const [row] = await tx<{ v: { ids: string[] } }[]>`
      select api.fin_bill_renegotiate(${input.bill}::uuid, ${tx.json(parts as never)}::jsonb, ${input.reason}) as v`;
    return { ids: row?.v.ids ?? [] };
  },
);

/** A bill cancelled, or a bill to receive written off, with the reason. */
export const closeBill = action(
  z.object({ bill: uuid, how: z.enum(["cancel", "write_off"]), reason }),
  async (input, { tx }) => {
    await tx`select api.fin_bill_close(${input.bill}::uuid, ${input.how}, ${input.reason})`;
    return {};
  },
);

/** Whom a bill to receive reminds, its own link of payment, or that it is not to be reminded (and back). */
export const setBillReminder = action(
  z.object({
    bill: uuid,
    person_id: uuid.nullable().optional(),
    pay_link: z.string().trim().max(320).nullable().optional(),
    remind: z.boolean().optional(),
    reason: z.string().trim().max(300).optional(),
  }),
  async (input, { tx }) => {
    const fields: Record<string, unknown> = {};
    if (input.person_id !== undefined) fields.person_id = input.person_id;
    if (input.pay_link !== undefined) fields.pay_link = input.pay_link || null;
    if (input.remind !== undefined) {
      fields.remind = input.remind;
      if (!input.remind) fields.reason = input.reason ?? "";
    }
    await tx`select api.fin_bill_reminder_set(${input.bill}::uuid, ${tx.json(fields as never)}::jsonb)`;
    return {};
  },
);

/** How the firm's client pays it: the Pix the firm already uses and its name, a link, or neither. */
export const savePaymentInfo = action(
  z.object({
    pix_kind: z.enum(["cnpj", "cpf", "email", "phone", "random"]).nullable(),
    pix_key: z.string().trim().max(140).nullable(),
    beneficiary: z.string().trim().max(140).nullable(),
    link: z.string().trim().max(320).nullable(),
  }),
  async (input, { tx }) => {
    await tx`select api.fin_payment_info_save(${tx.json(input as never)}::jsonb)`;
    return {};
  },
);

/** The firm's reminders of payment turned on or off, by who manages the firm account. */
export const setReminders = action(z.object({ on: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ on: boolean }[]>`select api.fin_reminders_set(${input.on}) as on`;
  return { on: row?.on ?? input.on };
});

/** A series OneJur made stopped with the reason: its open bills cancelled. */
export const stopSeries = action(z.object({ series: uuid, reason }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.fin_series_stop(${input.series}::uuid, ${input.reason}) as n`;
  return { cancelled: row?.n ?? 0 };
});

const legacyLine = z.union([
  z.object({
    line: z.number().int().min(1).max(2_000_000),
    key: z.string().regex(/^l:[0-9a-f]{48}$/u),
    direction: z.enum(["pay", "receive"]),
    counterparty: z.string().max(120).nullable(),
    description: z.string().max(300).nullable(),
    cents,
    due_on: day,
    competence_on: day,
    category: z.string().max(120).nullable(),
    cnj: z
      .string()
      .regex(/^[0-9]{20}$/u)
      .nullable(),
    typed_line: z
      .string()
      .regex(/^[0-9]{47,48}$/u)
      .nullable(),
  }),
  z.object({ line: z.number().int().min(1).max(2_000_000), problem: z.string().regex(/^[a-z_]{2,40}$/u) }),
]);

/** A call of old bills brought from the system the firm used before: at most 500 lines, the first opens the batch. */
export const importBills = action(
  z.object({ batch: uuid.nullable(), file: z.string().max(200), lines: z.array(legacyLine).min(1).max(500) }),
  async (input, { tx }) => {
    const lines = input.lines.map((line) => ("cents" in line ? { ...line, cents: String(line.cents) } : line));
    const [row] = await tx<{ v: { batch: string; created: number; exists: number; refused: number } }[]>`
      select api.fin_bills_import(${input.batch}::uuid, ${input.file}, ${tx.json(lines as never)}::jsonb) as v`;
    return row?.v ?? { batch: null, created: 0, exists: 0, refused: 0 };
  },
);

/** A batch of old bills undone: the open ones with nothing paid cancelled, the paid ones kept. */
export const undoBillsImport = action(z.object({ batch: uuid, reason }), async (input, { tx }) => {
  const [row] = await tx<{ v: { reverted: number; kept: number } }[]>`
    select api.fin_bills_import_undo(${input.batch}::uuid, ${input.reason}) as v`;
  return row?.v ?? { reverted: 0, kept: 0 };
});

/** A document of the books read by OneJur for a bill or an entry: the reading's id, which the form waits on. */
export const requestBooksReading = action(
  z.object({ fileId: uuid, direction: z.enum(["pay", "receive"]), target: z.enum(["bill", "entry"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.fin_read_document(${input.fileId}::uuid, ${input.direction}, ${input.target}) as id`;
    return { reading: row?.id ?? null };
  },
);
