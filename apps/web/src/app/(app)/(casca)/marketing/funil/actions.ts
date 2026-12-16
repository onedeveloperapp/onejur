"use server";

// The acts of the Funil (parity MK-002, MK-004, MK-005): each through the marketing domain's commands, which the
// database checks again; the Funil and the attendance read again after one, and the live mark `funil` moves the others'
// screens.
import { revalidatePath } from "next/cache";
import {
  answerFunnelSuggestion,
  loseFunnelCard,
  moveFunnelCard,
  saveFunnelStages,
  setFunnelValue,
  undoFunnelMove,
} from "../../../../../domains/marketing/index.ts";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing", "layout");
  revalidatePath("/atendimento");
  return { code: null };
}

export async function moveCardAction(card: string, stage: string): Promise<Settled> {
  return settled(await moveFunnelCard({ card, stage }));
}

export async function loseCardAction(card: string, reason: string | null, reasonId: string | null): Promise<Settled> {
  return settled(await loseFunnelCard({ card, reason, reasonId }));
}

export async function undoMoveAction(card: string): Promise<Settled> {
  return settled(await undoFunnelMove({ card }));
}

export async function answerSuggestionAction(card: string, accept: boolean): Promise<Settled> {
  return settled(await answerFunnelSuggestion({ card, accept }));
}

export async function setValueAction(card: string, cents: number | null): Promise<Settled> {
  return settled(await setFunnelValue({ card, cents }));
}

/** An area's stages: saved, or the stage taken out whose open cards still need a place. */
export async function saveStagesAction(input: {
  area: string;
  stages: { id: string | null; name: string; rule: string | null }[];
  moves: Record<string, string>;
  reasons: string[] | null;
}): Promise<{ code: string | null; saved: boolean; stage: string | null; cards: number }> {
  const result = await saveFunnelStages(input);
  if (!result.ok) return { code: result.code, saved: false, stage: null, cards: 0 };
  if (result.data.saved) settled(result);
  return { code: null, saved: result.data.saved, stage: result.data.stage, cards: result.data.cards };
}
