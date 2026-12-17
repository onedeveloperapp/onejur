// What the books' part "dinheiro" writes (docs/PLANO.md F10; FI-033, FI-041 to FI-066, FI-090), each through action()
// and an api command that checks the level, the function, the second factor and the books again: the fee terms, a
// case's fees, splits and costs, the money's path, an alvará registered as received, the parts passed on, held or of a
// minor, "Emitir" a client's paper; and, by the client's link, the account they receive in and their confirmation.
import type { TransactionSql } from "postgres";
import { z } from "zod";
import { action, refusalCode } from "../../infra/action.ts";
import { asServer } from "../../infra/db.ts";

const uuid = z.uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const reason = z.string().trim().min(3).max(300);
const digits = (max: number) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^[0-9]{0,${max}}$`, "u"));
const percent = z
  .string()
  .trim()
  .regex(/^([0-9]{1,3}([.][0-9]{1,2})?)?$/u);

/** The fees of a case or the firm's terms as a form sends them: cents and counts as digits, percents with a dot. */
export const feeFields = z.object({
  entry_cents: digits(12).optional().default(""),
  installments: digits(3).optional().default(""),
  installment_cents: digits(12).optional().default(""),
  monthly_cents: digits(12).optional().default(""),
  monthly_months: digits(3).optional().default(""),
  success_percent: percent.optional().default(""),
  success_min_cents: digits(12).optional().default(""),
  settlement_percent: percent.optional().default(""),
  hearing_cents: digits(12).optional().default(""),
  appeal_cents: digits(12).optional().default(""),
  late_fine_percent: percent.optional().default(""),
  late_interest_percent: percent.optional().default(""),
});

export const saveFeeTerms = action(
  z.object({
    area_id: uuid.nullable(),
    case_type: z.string().trim().max(80).nullable(),
    module_key: z.string().max(40).nullable(),
    fees: feeFields,
  }),
  async (input, { tx }) => {
    const fields = { ...input.fees, area_id: input.area_id, case_type: input.case_type, module_key: input.module_key };
    const [row] = await tx<{ id: string }[]>`select api.fin_fee_terms_save(${tx.json(fields)}::jsonb) as id`;
    return { id: row?.id ?? null };
  },
);

/** Who decides asks OneJur to read the fee terms of the firm's contract again (FI-042); the reading runs in the queue. */
export const askFeeTermsReading = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.fee_terms_read_ask()`;
  return {};
});

export const archiveFeeTerms = action(z.object({ terms: uuid }), async (input, { tx }) => {
  await tx`select api.fin_fee_terms_archive(${input.terms}::uuid)`;
  return {};
});

export const saveCaseFees = action(
  z.object({ case: uuid, fromTerms: z.boolean(), fees: feeFields.optional() }),
  async (input, { tx }) => {
    const fields = input.fromTerms ? { from_terms: "true" } : (input.fees ?? {});
    const [row] = await tx<{ v: string }[]>`
      select api.fin_case_fees_save(${input.case}::uuid, ${tx.json(fields)}::jsonb) as v`;
    return { source: row?.v ?? null };
  },
);

export const saveFeeSplit = action(
  z.object({
    case: uuid,
    name: z.string().trim().min(3).max(120),
    document: z.string().trim().max(20),
    bar_registration: z.string().trim().max(20),
    percent: z.string().trim().max(6),
  }),
  async (input, { tx }) => {
    const { case: caseId, ...fields } = input;
    const [row] = await tx<{ id: string }[]>`
      select api.fin_fee_split_save(${caseId}::uuid, ${tx.json(fields)}::jsonb) as id`;
    return { id: row?.id ?? null };
  },
);

export const endFeeSplit = action(z.object({ split: uuid, reason }), async (input, { tx }) => {
  await tx`select api.fin_fee_split_end(${input.split}::uuid, ${input.reason})`;
  return {};
});

export const saveCaseCost = action(
  z.object({
    case: uuid,
    description: z.string().trim().min(2).max(200),
    cents: z.number().int().positive().max(1e13),
    spent_on: day,
    paid_by: z.enum(["firm", "client"]),
    owed_by: z.enum(["client", "re"]).nullable(),
    file_id: uuid.nullable().optional(),
  }),
  async (input, { tx }) => {
    const { case: caseId, ...rest } = input;
    const fields = { ...rest, cents: String(rest.cents), file_id: rest.file_id ?? null };
    const [row] = await tx<{ id: string }[]>`
      select api.fin_case_cost_save(${caseId}::uuid, ${tx.json(fields)}::jsonb) as id`;
    return { id: row?.id ?? null };
  },
);

export const absorbCaseCost = action(z.object({ cost: uuid, reason }), async (input, { tx }) => {
  await tx`select api.fin_case_cost_absorb(${input.cost}::uuid, ${input.reason})`;
  return {};
});

export const setMoneyPath = action(z.object({ path: z.enum(["firm", "direct"]) }), async (input, { tx }) => {
  await tx`select api.fin_money_path_set(${input.path})`;
  return {};
});

export const setCaseMoneyPath = action(
  z.object({ case: uuid, path: z.enum(["firm", "direct"]).nullable() }),
  async (input, { tx }) => {
    await tx`select api.fin_case_money_path_set(${input.case}::uuid, ${input.path})`;
    return {};
  },
);

/** An alvará registered as received on the case's outcome card (FI-090): the books' work follows by the queue. */
export const registerAlvara = action(
  z.object({ lawsuit: uuid, fact: uuid.nullable(), on: day, cents: z.number().int().positive().max(1e13) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.fact_received(${input.lawsuit}::uuid, ${input.fact}::uuid, ${input.on}::date, ${input.cents}) as id`;
    return { fact: row?.id ?? null };
  },
);

export const recordSharePaid = action(z.object({ share: uuid, paidOn: day }), async (input, { tx }) => {
  await tx`select api.fin_share_paid(${input.share}::uuid, ${input.paidOn}::date)`;
  return {};
});

export const decideHeldShare = action(
  z.object({ share: uuid, decision: z.enum(["lowered", "paid_whole", "resent"]) }),
  async (input, { tx }) => {
    await tx`select api.fin_share_hold(${input.share}::uuid, ${input.decision})`;
    return {};
  },
);

export const recordMinorOrder = action(
  z.object({ share: uuid, order: z.enum(["deposited", "released", "accounts"]) }),
  async (input, { tx }) => {
    await tx`select api.fin_share_minor(${input.share}::uuid, ${input.order})`;
    return {};
  },
);

export const issueClientPaper = action(z.object({ paper: uuid }), async (input, { tx }) => {
  await tx`select api.fin_paper_issue(${input.paper}::uuid)`;
  return {};
});

// ---------- By the client's link (FI-064) ----------

type LinkAnswer<T> = { ok: true; data: T } | { ok: false; code: string };
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/u;

async function byToken<T>(token: string, work: (tx: TransactionSql) => Promise<T>): Promise<LinkAnswer<T>> {
  if (!TOKEN.test(token)) return { ok: false, code: "link_closed" };
  try {
    return { ok: true, data: await asServer(work) };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

const accountInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("pix"), pix_key: z.string().trim().min(11).max(20) }),
  z.object({
    kind: z.literal("conta"),
    bank: z.string().trim().min(2).max(80),
    agency: z.string().trim().min(1).max(12),
    account: z.string().trim().min(1).max(20),
    own: z.literal(true),
  }),
]);

/** The client gives the account they receive in, always in their own CPF. */
export async function giveLinkAccount(token: string, input: unknown): Promise<LinkAnswer<Record<string, never>>> {
  const parsed = accountInput.safeParse(input);
  if (!parsed.success) return { ok: false, code: "account_invalid" };
  const { kind, ...data } = parsed.data;
  const fields = "own" in data ? { ...data, own: "true" } : data;
  return byToken(token, async (tx) => {
    await tx`select api.link_money_account(${token}, ${kind}, ${tx.json(fields)}::jsonb)`;
    return {};
  });
}

/** The client says they received a part passed on to them. */
export async function confirmLinkShare(token: string, input: unknown): Promise<LinkAnswer<Record<string, never>>> {
  const parsed = z.object({ share: uuid }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    await tx`select api.link_money_confirm(${token}, ${parsed.data.share}::uuid)`;
    return {};
  });
}
