// What a person of the firm changes on the Funil (docs/PLANO.md F12; parity MK-002, MK-004, MK-005): each a command of
// the database (api.funnel_*), which checks who may again. The limits are the database's (FUNNEL_LIMITS, said once in
// the screen's rules): the schemas below, the forms' maxLength and the columns' checks say the same numbers.
import { z } from "zod";
import { LOSE_MINUTES, REMARKETING_MOST, STEP_MINUTES } from "@onejur/rules/remarketing";
import { action } from "../../infra/action.ts";
import { FUNNEL_LIMITS } from "./views/funnel.ts";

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
