// What a person of the firm changes on the Funil (docs/PLANO.md F12; parity MK-002, MK-004, MK-005): each a command of
// the database (api.funnel_*), which checks who may again. The limits are the database's (FUNNEL_LIMITS, said once in
// the screen's rules): the schemas below, the forms' maxLength and the columns' checks say the same numbers.
import { z } from "zod";
import { LOSE_MINUTES, REMARKETING_MOST, STEP_MINUTES } from "@onejur/rules/remarketing";
import { action, refusalCode } from "../../infra/action.ts";
import { write, type Claims } from "../../infra/db.ts";
import { CONTENT_LIMITS } from "./views/content.ts";
import { FUNNEL_LIMITS } from "./views/funnel.ts";
import {
  cleanFilters,
  SEGMENT_COLUMNS,
  SEGMENT_LIMITS,
  SEGMENT_ORIGINS,
  SEGMENT_OUTCOMES,
  type SegmentFilters,
} from "./views/segments.ts";
import type { SegmentExportRead } from "./views/types.ts";

const id = z.string().uuid();

/** A card moved to a stage by a person, or a lost card brought back (MK-004): answers what it did. */
export const moveFunnelCard = action(z.object({ card: id, stage: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.funnel_card_move(${input.card}::uuid, ${input.stage}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** A card marked lost with a reason of the platform's or of the firm's (MK-004). */
export const loseFunnelCard = action(
  z.object({
    card: id,
    reason: z.string().trim().min(FUNNEL_LIMITS.reason.min).max(FUNNEL_LIMITS.reason.max).nullable(),
    reasonId: id.nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`
      select api.funnel_card_lose(${input.card}::uuid, ${input.reason}, ${input.reasonId}::uuid) as s`;
    return { did: row?.s ?? null };
  },
);

/** A move OneJur read, undone: the card goes back and is the person's from then on (MK-004). */
export const undoFunnelMove = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.funnel_card_undo(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** OneJur's suggestion taken or turned down (MK-003, MK-004). */
export const answerFunnelSuggestion = action(z.object({ card: id, accept: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`
    select api.funnel_suggestion_answer(${input.card}::uuid, ${input.accept}) as s`;
  return { did: row?.s ?? null };
});

/** A card's value, the firm's expected fees, given or taken out (MK-005). */
export const setFunnelValue = action(
  z.object({ card: id, cents: z.number().int().min(0).max(FUNNEL_LIMITS.valueCents).nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`select api.funnel_card_value(${input.card}::uuid, ${input.cents}) as s`;
    return { did: row?.s ?? null };
  },
);

const STAGE = z.object({
  id: id.nullable(),
  name: z.string().trim().max(FUNNEL_LIMITS.stageName.max),
  rule: z.string().trim().max(FUNNEL_LIMITS.stageRule.max).nullable(),
});

/**
 * An area's stages and the firm's own reasons (MK-002), by who decides for the firm: answers whether they were saved,
 * or the stage taken out whose open cards need a place.
 */
export const saveFunnelStages = action(
  z.object({
    area: id,
    stages: z.array(STAGE).min(1).max(FUNNEL_LIMITS.stages),
    moves: z.record(id, id),
    reasons: z
      .array(z.string().trim().min(FUNNEL_LIMITS.reason.min).max(FUNNEL_LIMITS.reason.max))
      .max(FUNNEL_LIMITS.reasons)
      .nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: { saved: boolean; stage_id?: string; cards?: number } }[]>`
      select api.funnel_stages_save(${input.area}::uuid, ${tx.json(input.stages as never)}::jsonb,
                                    ${tx.json(input.moves as never)}::jsonb,
                                    ${input.reasons === null ? null : tx.json(input.reasons as never)}::jsonb) as r`;
    const result = row?.r ?? { saved: false };
    return { saved: result.saved, stage: result.stage_id ?? null, cards: result.cards ?? 0 };
  },
);

/**
 * A stage's rule of remarketing (MK-014), by who decides for the firm: on or off, the minutes before each message and
 * what follows the last; a null `enabled` gives the stage back to OneJur's proposal.
 */
export const saveRemarketingRule = action(
  z.object({
    stage: id,
    enabled: z.boolean().nullable(),
    steps: z.array(z.number().int().min(STEP_MINUTES.min).max(STEP_MINUTES.max)).max(REMARKETING_MOST),
    loseAfter: z.number().int().min(LOSE_MINUTES.min).max(LOSE_MINUTES.max).nullable(),
    loseReason: z.string().trim().min(FUNNEL_LIMITS.reason.min).max(FUNNEL_LIMITS.reason.max).nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`
      select api.remarketing_rule_save(${input.stage}::uuid, ${input.enabled}, ${input.steps}::int[],
                                       ${input.loseAfter}, ${input.loseReason}) as s`;
    return { did: row?.s ?? null };
  },
);

/** A card's remarketing stopped for this silence (MK-017, MK-018). */
export const stopRemarketing = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.remarketing_stop(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** A card's remarketing started again, counted from now (MK-018). */
export const restartRemarketing = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.remarketing_restart(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** The loss OneJur recorded for a silence, undone: the card comes back (MK-016, MK-018). */
export const undoRemarketingLoss = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.remarketing_undo(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

const short = (most: number) => z.string().trim().min(1).max(most);
const age = z.number().int().min(SEGMENT_LIMITS.age.min).max(SEGMENT_LIMITS.age.max).nullable().optional();

/** A segment's filters as the panel sends them (MK-029); the database checks again that they fit the firm's areas. */
const segmentFilters = z
  .object({
    area: id.nullable().optional(),
    case_types: z.array(short(80)).max(SEGMENT_LIMITS.caseTypes).optional(),
    origins: z.array(z.enum(SEGMENT_ORIGINS)).max(SEGMENT_ORIGINS.length).optional(),
    age_min: age,
    age_max: age,
    outcomes: z.array(z.enum(SEGMENT_OUTCOMES)).max(SEGMENT_OUTCOMES.length).optional(),
    active: z.boolean().nullable().optional(),
    cities: z.array(short(120)).max(SEGMENT_LIMITS.cities).optional(),
    ufs: z
      .array(z.string().regex(/^[A-Z]{2}$/u))
      .max(SEGMENT_LIMITS.ufs)
      .optional(),
    professions: z.array(short(120)).max(SEGMENT_LIMITS.professions).optional(),
  })
  .strict();

/** A segment made, or one in use changed (MK-029): its name and its filters, kept with no empty one. */
export const saveSegment = action(
  z.object({
    segment: id.nullable(),
    name: z.string().trim().min(SEGMENT_LIMITS.name.min).max(SEGMENT_LIMITS.name.max),
    filters: segmentFilters,
  }),
  async (input, { tx }) => {
    const filters: SegmentFilters = cleanFilters(input.filters);
    const [row] = await tx<{ id: string }[]>`
      select api.segment_save(${input.segment}::uuid, ${input.name}, ${tx.json(filters as never)}::jsonb) as id`;
    return { id: row?.id ?? null };
  },
);

/** A segment archived with its reason: it leaves the list in use and is no longer exported (MK-029). */
export const archiveSegment = action(
  z.object({
    segment: id,
    reason: z.string().trim().min(SEGMENT_LIMITS.reason.min).max(SEGMENT_LIMITS.reason.max),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`select api.segment_archive(${input.segment}::uuid, ${input.reason}) as s`;
    return { did: row?.s ?? null };
  },
);

/** An archived segment brought back to the list in use (MK-029). */
export const restoreSegment = action(z.object({ segment: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.segment_archive(${input.segment}::uuid, null) as s`;
  return { did: row?.s ?? null };
});

/** The marketing term in force accepted for the firm, by the version read (MK-030). */
export const acceptMarketingTerm = action(z.object({ term: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.marketing_term_accept(${input.term}::uuid) as s`;
  return { did: row?.s ?? null };
});

/**
 * A segment's people for the spreadsheet the route writes (MK-031): one command, which checks who may, the term, the
 * day's limit and the most a file holds, and puts how many people and which columns on the record before answering. A
 * refusal is its code.
 */
export async function exportSegment(
  claims: Claims,
  input: { segment: string; columns: readonly string[] },
): Promise<{ ok: true; read: SegmentExportRead } | { ok: false; code: string }> {
  const columns = input.columns.filter((column) => (SEGMENT_COLUMNS as readonly string[]).includes(column));
  if (!id.safeParse(input.segment).success || columns.length === 0 || columns.length !== input.columns.length) {
    return { ok: false, code: "columns_invalid" };
  }
  try {
    const { result } = await write(claims, async (tx) => {
      const [row] = await tx<{ v: SegmentExportRead | null }[]>`
        select api.segment_export(${input.segment}::uuid, ${columns}::text[]) as v`;
      return row?.v ?? null;
    });
    return result ? { ok: true, read: result } : { ok: false, code: "failed" };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

/**
 * A person gives the channel of one cost of marketing, or changes it (MK-037, MK-038): Anúncio, Procura direta or
 * Geral, never a referral nor a client who came back. Who enters in the books, at aal2, never in a support visit.
 */
export const setCostChannel = action(
  z.object({ kind: z.enum(["bill", "entry"]), id, channel: z.enum(["ads", "organic", "general"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ c: string }[]>`
      select api.marketing_cost_channel_set(${input.kind}, ${input.id}::uuid, ${input.channel}) as c`;
    return { channel: row?.c ?? input.channel };
  },
);

/** OneJur's proposals confirmed as it made them, 1 to 200 at once (MK-037): answers how many it confirmed. */
export const confirmCostChannels = action(z.object({ rows: z.array(id).min(1).max(200) }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.marketing_cost_channels_confirm(${input.rows}::uuid[]) as n`;
  return { count: row?.n ?? 0 };
});

const address = z.string().trim().max(CONTENT_LIMITS.address.max).nullable();

/**
 * The Conteúdo's settings (MK-039), by who decides for the firm: where it publishes, how many pieces a week, who
 * approves and from which areas (null: every area). The first save starts OneJur's reading: answers whether it was.
 */
export const saveContentSettings = action(
  z.object({
    instagram: address,
    linkedin: address,
    youtube: address,
    perWeek: z.number().int().min(CONTENT_LIMITS.perWeek.min).max(CONTENT_LIMITS.perWeek.max),
    approvers: z.enum(["any_lawyer", "listed"]),
    approverIds: z.array(id).max(50),
    areaIds: z.array(id).min(1).max(50).nullable(),
  }),
  async (input, { tx }) => {
    const settings = {
      instagram: input.instagram,
      linkedin: input.linkedin,
      youtube: input.youtube,
      per_week: String(input.perWeek),
      approvers: input.approvers,
      approver_ids: input.approvers === "listed" ? input.approverIds : [],
      area_ids: input.areaIds,
    };
    const [row] = await tx<{ r: { first: boolean } | null }[]>`
      select api.content_settings_save(${tx.json(settings as never)}::jsonb) as r`;
    return { first: row?.r?.first === true };
  },
);

/** The Conteúdo set aside the first time it is asked ("Agora não", MK-039), by who decides for the firm. */
export const declineContent = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.content_decline()`;
  return { declined: true };
});

/** A piece taken out of the board (MK-047): its day is free, and OneJur plans again. */
export const dropContentPiece = action(z.object({ piece: id }), async (input, { tx }) => {
  await tx`select api.content_piece_drop(${input.piece}::uuid)`;
  return { dropped: true };
});

/**
 * A written piece's art asked now, before the five days of its day, or again when OneJur could not draw it (MK-047):
 * OneJur draws it and takes it to the lawyer. Answers the piece's status.
 */
export const askContentArt = action(z.object({ piece: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string | null }[]>`select api.content_art_ask(${input.piece}::uuid) as s`;
  return { status: row?.s ?? null };
});

/**
 * The theme of the firm's arts (MK-052), by who manages the firm's account: Claro, Escuro, Cor da marca, or OneJur's
 * choice by contrast (null). It holds for the arts asked after it, and the piece in front of the person is drawn again.
 */
export const saveArtTheme = action(
  z.object({ theme: z.enum(["claro", "escuro", "marca"]).nullable(), piece: id.nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string | null }[]>`
      select api.content_art_theme_save(${input.theme}, ${input.piece}::uuid) as s`;
    return { did: row?.s ?? null };
  },
);

/** What changes in a written piece (MK-045): OneJur rewrites it, checks it again and takes it back to the lawyer. */
export const changeContentPiece = action(
  z.object({ piece: id, note: z.string().trim().min(CONTENT_LIMITS.note.min).max(CONTENT_LIMITS.note.max) }),
  async (input, { tx }) => {
    await tx`select api.content_piece_change(${input.piece}::uuid, ${input.note})`;
    return { changed: true };
  },
);

/** A lawyer's approval of the very texts they read, by their fingerprint (MK-045). */
export const approveContentPiece = action(
  z.object({ piece: id, hash: z.string().regex(/^[0-9a-f]{32}$/u) }),
  async (input, { tx }) => {
    await tx`select api.content_piece_approve(${input.piece}::uuid, ${input.hash})`;
    return { approved: true };
  },
);

/** An approved piece marked as published, with the post's link on its network (MK-046). */
export const publishContentPiece = action(
  z.object({ piece: id, link: z.string().trim().min(10).max(CONTENT_LIMITS.link.max) }),
  async (input, { tx }) => {
    await tx`select api.content_piece_publish(${input.piece}::uuid, ${input.link})`;
    return { published: true };
  },
);
