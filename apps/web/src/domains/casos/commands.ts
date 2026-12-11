// The commands of the cases (docs/PLANO.md F3). Each is one transaction through action(); the database checks the
// firm, the second factor and the visit again, and writes the audit, the timeline and the job in the same transaction.
import { READ_PERSON_FIELDS } from "@onejur/rules/reading";
import { z } from "zod";
import { action } from "../../infra/action.ts";

const text = (max: number) => z.string().trim().max(max).optional().default("");
const mark = z.object({ document: z.uuid(), kind: z.string().max(40) });

/**
 * A person of the firm opens a case by hand, the exception (parity CA-001): of an area the firm has, for a person given
 * by their documents (each field read marked) or typed. A CPF the firm already has opens it for that person, and what
 * came only fills what they lack.
 */
export const openCase = action(
  z.object({
    area: z.uuid(),
    person: z.object({
      full_name: z.string().trim().min(3).max(160),
      cpf: text(20),
      birth_date: text(10),
      nationality: text(60),
      email: text(160),
      phone: text(20),
      postal_code: text(9),
      street: text(160),
      address_number: text(20),
      complement: text(120),
      district: text(120),
      city: text(120),
      uf: text(2),
    }),
    read: z.partialRecord(z.enum(READ_PERSON_FIELDS), mark).optional(),
    note: text(2000),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ opened: { case: string; number: number } }[]>`
      select api.open_case(${input.area}::uuid, ${tx.json(input.person as never)}::jsonb,
        ${tx.json((input.read ?? {}) as never)}::jsonb, ${input.note}) as opened`;
    if (!row) throw new Error("case_not_opened");
    return { id: row.opened.case, number: row.opened.number };
  },
);
