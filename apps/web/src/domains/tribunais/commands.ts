// The commands of the publications and the deadlines (parity TB-023 to TB-046; docs/PLANO.md F6). A page's
// "use server" file calls these; the database decides who may and keeps the trail.
import { z } from "zod";
import { action } from "../../infra/action.ts";

const CATEGORIES = ["prazo", "audiencia", "decisao", "pagamento", "ciencia", "outro"] as const;
const text = (max: number) => z.string().trim().max(max);

export const triagePublication = action(
  z.object({ publication: z.uuid(), category: z.enum(CATEGORIES) }),
  async (input, { tx }) => {
    await tx`select api.publication_triage(${input.publication}::uuid, ${input.category})`;
    return { publication: input.publication, category: input.category };
  },
);

export const ackPublication = action(z.object({ publication: z.uuid() }), async (input, { tx }) => {
  await tx`select api.publication_ack(${input.publication}::uuid)`;
  return { publication: input.publication };
});

export const settlePublicationDeadline = action(
  z.object({ publication: z.uuid(), deadline: z.uuid().nullable(), reason: text(300) }),
  async (input, { tx }) => {
    await tx`select api.publication_settle_deadline(${input.publication}::uuid, ${input.deadline}::uuid, ${input.reason})`;
    return { publication: input.publication };
  },
);

export const readDjenNow = action(z.object({ registration: z.uuid().nullable() }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.djen_read_now(${input.registration}::uuid) as n`;
  return { count: Number(row?.n ?? 0) };
});

export const saveDeadline = action(
  z.object({
    lawsuit: z.uuid(),
    act: text(60).nullable(),
    title: text(160),
    days: z.coerce.number().int().min(1).max(365).nullable(),
    counting: z.enum(["business", "calendar"]).nullable(),
    startOn: z.iso.date().nullable(),
    publication: z.uuid().nullable(),
  }),
  async (input, { tx }) => {
    const payload = {
      act: input.act || null,
      title: input.title || null,
      days: input.days,
      counting: input.counting,
      start_on: input.startOn,
      publication: input.publication,
      trigger: input.publication ? "publication" : "day",
    };
    const [row] = await tx<{ id: string }[]>`
      select api.deadline_save(${input.lawsuit}::uuid, ${tx.json(payload)}::jsonb) as id`;
    return { id: row?.id ?? "" };
  },
);

export const confirmDeadline = action(
  z.object({ deadline: z.uuid(), day: z.iso.date(), reason: text(500) }),
  async (input, { tx }) => {
    await tx`select api.deadline_confirm(${input.deadline}::uuid, ${input.day}::date, ${input.reason || null})`;
    return { deadline: input.deadline, day: input.day };
  },
);

export const closeDeadline = action(
  z.object({ deadline: z.uuid(), how: z.enum(["done", "reopen", "cancel"]), reason: text(500) }),
  async (input, { tx }) => {
    await tx`select api.deadline_close(${input.deadline}::uuid, ${input.how}, ${input.reason || null})`;
    return { deadline: input.deadline, how: input.how };
  },
);

export const recountDeadline = action(
  z.object({ deadline: z.uuid(), portalOn: z.iso.date().nullable() }),
  async (input, { tx }) => {
    await tx`select api.deadline_recount(${input.deadline}::uuid, ${input.portalOn}::date)`;
    return { deadline: input.deadline };
  },
);
