// The books' base writes (docs/PLANO.md F10; FI-001 to FI-011): opening the books, the levels, the registers and the
// entries, each through action() and an api command that checks the level, the second factor and the open books again.
// Each part of the books writes its own in a commands.<part>.ts of this folder.
import { z } from "zod";
import { action } from "../../infra/action.ts";

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const reason = z.string().trim().min(3).max(300);

export const openBooks = action(z.object({ firstDay: day }), async (input, { tx }) => {
  const [row] = await tx<
    { v: { ok: boolean; first: boolean } }[]
  >`select api.fin_open_books(${input.firstDay}::date) as v`;
  return { first: row?.v.first ?? true };
});

export const setBooksAccess = action(
  z.object({ user: uuid, level: z.enum(["none", "costs", "view", "operate", "configure"]) }),
  async (input, { tx }) => {
    await tx`select api.fin_access_set(${input.user}::uuid, ${input.level})`;
    return {};
  },
);

export const saveCategory = action(
  z.object({
    id: uuid.nullable(),
    kind: z.enum(["income", "expense", "client_money", "partner_in", "partner_out"]),
    name: z.string().trim().min(2).max(80),
    dre: z.string().max(20).nullable(),
    dfc: z.string().max(20).nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.fin_category_save(${input.id}::uuid, ${input.kind}, ${input.name}, ${input.dre}, ${input.dfc}) as id`;
    return { id: row?.id ?? null };
  },
);

export const saveCostCenter = action(
  z.object({ id: uuid.nullable(), name: z.string().trim().min(2).max(80) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select api.fin_cost_center_save(${input.id}::uuid, ${input.name}) as id`;
    return { id: row?.id ?? null };
  },
);

export const accountFields = z.object({
  kind: z.enum(["bank", "cash", "card", "receiving", "custody"]),
  name: z.string().trim().min(2).max(80),
  institution: z.string().trim().max(80).optional().default(""),
  number_tail: z.string().trim().max(8).optional().default(""),
  opening_cents: z.number().int().min(-1e13).max(1e13).optional().default(0),
  closing_day: z.number().int().min(1).max(31).nullable().optional(),
  due_day: z.number().int().min(1).max(31).nullable().optional(),
});

export const saveAccount = action(z.object({ id: uuid.nullable(), fields: accountFields }), async (input, { tx }) => {
  const fields = { ...input.fields, opening_cents: String(input.fields.opening_cents) };
  const [row] = await tx<
    { id: string }[]
  >`select api.fin_account_save(${input.id}::uuid, ${tx.json(fields)}::jsonb) as id`;
  return { id: row?.id ?? null };
});

export const archiveRegister = action(
  z.object({ what: z.enum(["account", "category", "cost_center"]), id: uuid, reason: reason.nullable() }),
  async (input, { tx }) => {
    await tx`select api.fin_archive(${input.what}, ${input.id}::uuid, ${input.reason})`;
    return {};
  },
);

export const entryFields = z.object({
  kind: z.enum(["income", "expense", "client_money", "partner", "transfer"]),
  way: z.enum(["in", "out"]).nullable().optional(),
  account_id: uuid,
  to_account_id: uuid.nullable().optional(),
  cents: z.number().int().min(1).max(9_999_999_999_999),
  occurred_on: day,
  competence_on: day.nullable().optional(),
  category_id: uuid.nullable().optional(),
  cost_center_id: uuid.nullable().optional(),
  case_id: uuid.nullable().optional(),
  file_id: uuid.nullable().optional(),
  counterparty: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().max(300).optional().default(""),
});

export const saveEntry = action(entryFields, async (input, { tx }) => {
  const fields = { ...input, cents: String(input.cents) };
  const [row] = await tx<{ v: { id: string; transfer?: string } }[]>`
    select api.fin_entry_save(${tx.json(fields)}::jsonb) as v`;
  return { id: row?.v.id ?? null };
});

export const cancelEntry = action(z.object({ id: uuid, reason }), async (input, { tx }) => {
  await tx`select api.fin_entry_cancel(${input.id}::uuid, ${input.reason})`;
  return {};
});

export const setMoneyApart = action(z.object({ id: uuid, apart: z.boolean() }), async (input, { tx }) => {
  await tx`select api.fin_money_apart(${input.id}::uuid, ${input.apart})`;
  return {};
});
