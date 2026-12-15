// The books' part "extrato" writes (docs/PLANO.md F10; FI-014 to FI-022): a statement begun, its lines sent a page at a
// time, finished or removed; a line decided by a person or undone. Each goes through action() and an api command that
// checks the level, the second factor and the open books again; the rule's own words come from the rule (memoWords).
import { memoWords } from "@onejur/rules/conciliacao";
import { z } from "zod";
import { action } from "../../infra/action.ts";

const uuid = z.uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);

export const statementFields = z.object({
  account: uuid,
  fileName: z.string().trim().min(1).max(200),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  format: z.enum(["ofx", "csv", "xlsx", "pdf"]),
  startsOn: day.nullable().optional(),
  endsOn: day.nullable().optional(),
  balance: z
    .object({ cents: z.number().int().min(-9_999_999_999_999).max(9_999_999_999_999), on: day })
    .nullable()
    .optional(),
  fileId: uuid.nullable().optional(),
});

export const beginStatement = action(statementFields, async (input, { tx }) => {
  const fields = {
    file_name: input.fileName,
    sha256: input.sha256,
    format: input.format,
    starts_on: input.startsOn ?? null,
    ends_on: input.endsOn ?? null,
    balance_cents: input.balance ? String(input.balance.cents) : null,
    balance_on: input.balance?.on ?? null,
    file_id: input.fileId ?? null,
  };
  const [row] = await tx<{ v: { id: string; already: boolean } }[]>`
    select api.fin_statement_begin(${input.account}::uuid, ${tx.json(fields)}::jsonb) as v`;
  return { id: row?.v.id ?? null, already: row?.v.already === true };
});

const linePayload = z.object({
  posted_on: day,
  cents: z.number().int().min(-9_999_999_999_999).max(9_999_999_999_999),
  memo: z.string().max(300),
  bank_id: z.string().max(120).nullable(),
  base: z.string().min(1).max(300),
  key: z.string().min(1).max(400),
});

export const addStatementLines = action(
  z.object({ statement: uuid, lines: z.array(linePayload).min(1).max(500) }),
  async (input, { tx }) => {
    const [row] = await tx<{ v: { added: number; known: number; repeated: number; outside: number } }[]>`
      select api.fin_statement_lines_add(${input.statement}::uuid, ${tx.json(input.lines)}::jsonb) as v`;
    return row?.v ?? { added: 0, known: 0, repeated: 0, outside: 0 };
  },
);

export const finishStatement = action(z.object({ statement: uuid }), async (input, { tx }) => {
  const [row] = await tx<
    { v: { new: number; known: number; repeated: number; gap_cents: number | null; bank_balance_on: string | null } }[]
  >`select api.fin_statement_finish(${input.statement}::uuid) as v`;
  return row?.v ?? null;
});

export const removeStatement = action(
  z.object({ statement: uuid, reason: z.string().trim().min(3).max(300) }),
  async (input, { tx }) => {
    await tx`select api.fin_statement_remove(${input.statement}::uuid, ${input.reason})`;
    return {};
  },
);

export const lineDecision = z.object({
  line: uuid,
  as: z.enum(["nothing", "entry", "bill", "join"]),
  kind: z.enum(["income", "expense", "client_money", "partner"]).nullable().optional(),
  categoryId: uuid.nullable().optional(),
  costCenterId: uuid.nullable().optional(),
  caseId: uuid.nullable().optional(),
  billId: uuid.nullable().optional(),
  entryId: uuid.nullable().optional(),
  counterparty: z.string().trim().max(120).optional().default(""),
  ruleWords: z.string().trim().max(200).optional().default(""),
});

export const decideLine = action(lineDecision, async (input, { tx }) => {
  // The words a person keeps as a rule, as the rule compares them (memoWords): no accent, no case, no punctuation.
  const words = memoWords(input.ruleWords);
  const fields = {
    as: input.as,
    kind: input.kind ?? null,
    category_id: input.categoryId ?? null,
    cost_center_id: input.costCenterId ?? null,
    case_id: input.caseId ?? null,
    bill_id: input.billId ?? null,
    entry_id: input.entryId ?? null,
    counterparty: input.counterparty,
    rule_words: words,
  };
  const [row] = await tx<{ v: { entry: string | null; rule: string | null } }[]>`
    select api.fin_line_decide(${input.line}::uuid, ${tx.json(fields)}::jsonb) as v`;
  return { entry: row?.v.entry ?? null, rule: row?.v.rule ?? null };
});

export const undoLine = action(z.object({ line: uuid }), async (input, { tx }) => {
  const [row] = await tx<{ v: { changed: boolean } }[]>`select api.fin_line_undo(${input.line}::uuid) as v`;
  return { changed: row?.v.changed === true };
});
