// The commands of the firm's library (parity IA-051; docs/PLANO.md F5). A verified source is saved from the citation
// the lawyer types, read here by the citation reader (views/source.ts), so the database stores the key and the words
// the pieces' citations are read into and keeps no copy of the rule. A page's "use server" file calls these.
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { DatabaseRefusal } from "../../infra/db.ts";
import { readSource } from "./views/source.ts";

const text = (max: number) => z.string().trim().max(max);

export const saveSource = action(
  z.object({
    id: z.uuid().nullable(),
    citation: text(300).min(1),
    title: text(300),
    quote: text(4000),
    quoteBefore: text(4000),
    sourceUrl: text(500),
    note: text(1000),
    inForceFrom: z.iso.date().nullable(),
  }),
  async (input, { tx }) => {
    const read = readSource(input.citation);
    if (!read.ok) throw new DatabaseRefusal(read.code);
    const [row] = await tx<{ id: string }[]>`
      select api.legal_source_save(${input.id}::uuid, ${read.key}, ${read.ref.kind}, ${read.ref.issuer},
        ${read.ref.number}, ${read.ref.article ?? null}, ${read.citation}, ${input.title}, ${input.quote},
        ${input.quoteBefore}, ${input.sourceUrl}, ${input.note}, ${input.inForceFrom}::date) as id`;
    return { id: row?.id ?? "", key: read.key, citation: read.citation };
  },
);

export const retireSource = action(z.object({ id: z.uuid(), reason: text(500) }), async (input, { tx }) => {
  await tx`select api.legal_source_retire(${input.id}::uuid, ${input.reason})`;
  return { id: input.id };
});
