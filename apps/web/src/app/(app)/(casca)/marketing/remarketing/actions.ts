"use server";

// The acts of the Remarketing (parity MK-014, MK-016, MK-018): a stage's rule, and a card's remarketing stopped,
// started again or its loss undone, each through the marketing domain's commands, which the database checks again. The
// Funil, the Remarketing and the attendance read again after one, and the live mark `funil` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  restartRemarketing,
  saveRemarketingRule,
  stopRemarketing,
  undoRemarketingLoss,
} from "../../../../../domains/marketing/index.ts";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing", "layout");
  revalidatePath("/atendimento");
  return { code: null };
}

export async function saveRuleAction(input: {
  stage: string;
  enabled: boolean | null;
  steps: number[];
  loseAfter: number | null;
  loseReason: string | null;
}): Promise<Settled> {
  return settled(await saveRemarketingRule(input));
}

export async function stopRemarketingAction(card: string): Promise<Settled> {
  return settled(await stopRemarketing({ card }));
}

export async function restartRemarketingAction(card: string): Promise<Settled> {
  return settled(await restartRemarketing({ card }));
}

export async function undoRemarketingAction(card: string): Promise<Settled> {
  return settled(await undoRemarketingLoss({ card }));
}
