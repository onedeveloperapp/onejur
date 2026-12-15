// What the team's part "pessoas" writes (docs/PLANO.md F11; parity TR-061 to TR-063, TR-065, TR-066): the reading of
// the document of an admission, the admission with its invitation, the bond, the exit, the report of a month's payroll
// sent to be read, a line of it, and its closing. Each through action() and an api command that checks the person's
// right, the second factor and the visit again; the rule that decides runs here (folha-v1: the day of the charges, and
// the day of pay checked), and its version is stored with what the closing wrote.
import { guidesDay, monthLabel, monthOf, payDayFits, PAYROLL_RULE } from "@onejur/rules/folha";
import { TEAM_BONDS } from "@onejur/rules/vinculo";
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { DatabaseRefusal } from "../../infra/db.ts";
import { TEAM_LIMITS } from "./views/pessoas-limites.ts";
import { t } from "./views/words.ts";

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const month = z.string().regex(/^\d{4}-\d{2}(-01)?$/u);
const FUNCTIONS = ["socio", "advogado", "controladoria", "atendimento"] as const;

/** The fields of a person of the team, as the admission and the bond take them. */
export const teamFields = z.object({
  name: z.string().trim().min(2).max(TEAM_LIMITS.name).optional(),
  job_title: z.string().trim().max(TEAM_LIMITS.jobTitle).optional(),
  bond: z.enum(TEAM_BONDS).optional(),
  cost_center_id: uuid.nullable().optional(),
  cpf: z.string().trim().max(20).optional(),
  admitted_on: day.nullable().optional(),
});

/** OneJur reads the document of an admission (the panel follows the reading). */
export const requestAdmissionReading = action(z.object({ fileId: uuid }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.team_admission_read(${input.fileId}::uuid) as id`;
  return { reading: row?.id ?? null };
});

/** Who manages the team admits a person, from the document or typed, and invites them when they will use OneJur. */
export const admitPerson = action(
  teamFields.extend({
    name: z.string().trim().min(2).max(TEAM_LIMITS.name),
    bond: z.enum(TEAM_BONDS),
    email: z.string().trim().toLowerCase().max(TEAM_LIMITS.email).optional().default(""),
    uses_onejur: z.boolean().optional().default(false),
    firm_function: z.enum(FUNCTIONS).nullable().optional(),
    file_id: uuid.nullable().optional(),
  }),
  async (input, { tx }) => {
    const fields = { ...input, email: input.email || null, job_title: input.job_title || null, cpf: input.cpf || null };
    const [row] = await tx<{ person_id: string; invitation_id: string | null; token: string | null; pops: number }[]>`
      select * from api.team_admit(${tx.json(fields as never)}::jsonb)`;
    if (!row) throw new DatabaseRefusal("failed");
    return { person: row.person_id, invitation: row.invitation_id, token: row.token, pops: row.pops };
  },
);

/** The bond, the role's title and the cost centre of a person of the team (and what else the panel holds). */
export const savePerson = action(z.object({ person: uuid, fields: teamFields }), async (input, { tx }) => {
  const fields = Object.fromEntries(
    Object.entries(input.fields)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, value === "" ? null : value]),
  );
  const [row] = await tx<{ id: string }[]>`
    select api.team_person_save(${input.person}::uuid, ${tx.json(fields as never)}::jsonb) as id`;
  return { person: row?.id ?? input.person };
});

/** The exit of a person: the day and the reason; OneJur ends the account's access on that day. */
export const registerExit = action(
  z.object({ person: uuid, on: day, reason: z.string().trim().min(3).max(TEAM_LIMITS.reason) }),
  async (input, { tx }) => {
    const [row] = await tx<{ pops: number; ends_at: Date | null }[]>`
      select * from api.team_exit(${input.person}::uuid, ${input.on}::date, ${input.reason})`;
    return { pops: row?.pops ?? 0, endsAt: row?.ends_at ? row.ends_at.toISOString() : null };
  },
);

/** The accountant's report of a month, sent for OneJur to read; its lines come to the month by themselves. */
export const requestPayrollReading = action(z.object({ month, fileId: uuid }), async (input, { tx }) => {
  const first = monthOf(input.month);
  if (!first) throw new DatabaseRefusal("month");
  const [row] = await tx<{ id: string }[]>`select api.payroll_read(${first}::date, ${input.fileId}::uuid) as id`;
  return { reading: row?.id ?? null };
});

const cents = z.number().int().min(0).max(TEAM_LIMITS.cents);

/** A line of an open month: a value typed, whose it is, set aside or back, or the name included in the Time. */
export const savePayrollLine = action(
  z.object({
    line: uuid,
    fields: z.object({
      gross_cents: cents.optional(),
      charges_cents: cents.optional(),
      benefits_cents: cents.optional(),
      net_cents: cents.optional(),
      team_person_id: uuid.nullable().optional(),
      set_aside: z.boolean().optional(),
      include: z.enum(["empregado", "estagiario"]).optional(),
    }),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string | null }[]>`
      select api.payroll_line_save(${input.line}::uuid, ${tx.json(input.fields as never)}::jsonb) as id`;
    return { person: row?.id ?? null };
  },
);

/**
 * The month's payroll closed by who enters in the books: the day of pay the person gave (the fifth working day of the
 * month after proposed, folha-v1), checked by the rule, the charges on the 20th of the month after; the bills written
 * by the books with the payroll's words.
 */
export const closePayroll = action(z.object({ month, payOn: day }), async (input, { tx }) => {
  const first = monthOf(input.month);
  if (!first) throw new DatabaseRefusal("month");
  if (!payDayFits(first, input.payOn)) throw new DatabaseRefusal("pay_on");
  const label = monthLabel(first);
  const words = {
    net: t("folha.bill_net", { month: label }),
    charges: t("folha.bill_charges", { month: label }),
    benefits: t("folha.bill_benefits", { month: label }),
  };
  const [row] = await tx<{ bills: number; total_cents: string }[]>`
    select * from api.payroll_close(${first}::date, ${input.payOn}::date, ${guidesDay(first)}::date,
      ${tx.json(words)}::jsonb, ${PAYROLL_RULE})`;
  return { bills: row?.bills ?? 0, totalCents: Number(row?.total_cents ?? 0) };
});
