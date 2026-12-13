// The commands of the firm's library (parity IA-051, IA-053; docs/PLANO.md F5). A verified source is saved from the citation
// the lawyer types, read here by the citation reader (views/source.ts), so the database stores the key and the words
// the pieces' citations are read into and keeps no copy of the rule. A page's "use server" file calls these.
import { checkModel } from "@onejur/rules/modelos";
import { z } from "zod";
import { action, operatorAction } from "../../infra/action.ts";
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

const DOCUMENTS = [
  "peticao",
  "peca_processo",
  "procuracao",
  "contrato",
  "declaracao_residencia",
  "declaracao_hipossuficiencia",
] as const;

/**
 * A model of the firm's library saved by a sócio or an advogado (parity IA-053): every mark of its text one its kind
 * takes (the rule @onejur/rules/modelos, checked here, so a typo never reaches the database), then the database's own
 * checks of the form, the limits and one default per use.
 */
export const saveModel = action(
  z.object({
    id: z.uuid().nullable(),
    name: text(120),
    document: z.enum(DOCUMENTS),
    proceedingKind: z.enum(["juizado", "comum"]).nullable(),
    pieceKind: text(60).nullable(),
    area: z.uuid().nullable(),
    module: text(40).nullable(),
    problem: text(40).nullable(),
    body: z.string().max(200000),
    isDefault: z.boolean(),
    fromPlatform: z.uuid().nullable(),
  }),
  async (input, { tx }) => {
    const problem = checkModel(input.document, input.body);
    if (problem) throw new DatabaseRefusal(problem.code);
    const [row] = await tx<{ id: string }[]>`
      select api.model_save(${input.id}::uuid, ${input.name}, ${input.document}, ${input.proceedingKind},
        ${input.pieceKind}, ${input.area}::uuid, ${input.module}, ${input.problem}, ${input.body}, ${input.isDefault},
        ${input.fromPlatform}::uuid) as id`;
    return { id: row?.id ?? "" };
  },
);

export const removeModel = action(z.object({ id: z.uuid() }), async (input, { tx }) => {
  await tx`select api.model_remove(${input.id}::uuid)`;
  return { id: input.id };
});

/** A request for a model made of a document the firm sent for it (IA-055): what it was sent as, the module chosen. */
export const requestModelImport = action(
  z.object({ fileId: z.uuid(), expected: z.enum(DOCUMENTS).nullable(), module: text(40).nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.model_import_request(${input.fileId}::uuid, ${input.expected}, ${input.module}) as id`;
    return { id: row?.id ?? "" };
  },
);

/** The firm's answers to a round of questions; the marking runs again with them. */
export const answerModelImport = action(
  z.object({ id: z.uuid(), answers: z.array(text(1000)).max(5) }),
  async (input, { tx }) => {
    await tx`select api.model_import_answer(${input.id}::uuid, ${input.answers}::text[])`;
    return { id: input.id };
  },
);

/** The model OneJur prepared, saved by a person under the name they give. */
export const saveModelImport = action(
  z.object({ id: z.uuid(), name: text(120), isDefault: z.boolean() }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.model_import_save(${input.id}::uuid, ${input.name}, ${input.isDefault}) as id`;
    return { id: row?.id ?? "" };
  },
);

export const dismissModelImport = action(z.object({ id: z.uuid() }), async (input, { tx }) => {
  await tx`select api.model_import_dismiss(${input.id}::uuid)`;
  return { id: input.id };
});

// ---------- The platform's content, the operator's (IA-054) ----------

/** A model of the platform written by the operator: its marks checked by the rule, the rest by the database. */
export const savePlatformModel = operatorAction(
  z.object({
    id: z.uuid().nullable(),
    name: text(120),
    document: z.enum(DOCUMENTS),
    proceedingKind: z.enum(["juizado", "comum"]).nullable(),
    pieceKind: text(60).nullable(),
    module: text(40).nullable(),
    body: z.string().max(200000),
    instructions: text(4000),
    isDefault: z.boolean(),
    provisional: z.boolean(),
  }),
  async (input, { tx }) => {
    const problem = checkModel(input.document, input.body);
    if (problem) throw new DatabaseRefusal(problem.code);
    const [row] = await tx<{ id: string }[]>`
      select admin.save_platform_model(${input.id}::uuid, ${input.name}, ${input.document}, ${input.proceedingKind},
        ${input.pieceKind}, ${input.module}, ${input.body}, ${input.instructions}, ${input.isDefault},
        ${input.provisional}) as id`;
    return { id: row?.id ?? "" };
  },
);

export const retirePlatformModel = operatorAction(z.object({ id: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.retire_platform_model(${input.id}::uuid)`;
  return { id: input.id };
});

/** A source of the platform saved by the operator, read from its citation by the same reader as a firm's. */
export const savePlatformSource = operatorAction(
  z.object({
    citation: text(300).min(1),
    title: text(300),
    quote: text(4000),
    quoteBefore: text(4000),
    sourceUrl: text(500),
    note: text(1000),
    inForceFrom: z.iso.date().nullable(),
    module: text(40).nullable(),
  }),
  async (input, { tx }) => {
    const read = readSource(input.citation);
    if (!read.ok) throw new DatabaseRefusal(read.code);
    await tx`
      select admin.save_platform_source(${read.key}, ${read.ref.kind}, ${read.ref.issuer}, ${read.ref.number},
        ${read.ref.article ?? null}, ${read.citation}, ${input.title}, ${input.quote}, ${input.quoteBefore},
        ${input.sourceUrl}, ${input.note}, ${input.inForceFrom}::date, ${input.module})`;
    return { key: read.key, citation: read.citation };
  },
);

export const retirePlatformSource = operatorAction(
  z.object({ key: text(200), reason: text(500) }),
  async (input, { tx }) => {
    await tx`select admin.retire_platform_source(${input.key}, ${input.reason})`;
    return { key: input.key };
  },
);
