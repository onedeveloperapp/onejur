"use server";

// The act of "O que o OneJur decide" (parity IA-019): how OneJur takes one decision, through the AI domain's command,
// which the database checks again (who may, the modes the decision allows, the share).
import { revalidatePath } from "next/cache";
import { isAutonomyMode, setAutonomy } from "../../../../../domains/ia/index.ts";

export interface ChoiceState {
  code: string | null;
  /** Saved: changed, or the same choice the firm already had. */
  done: "changed" | "unchanged" | null;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveChoiceAction(_previous: ChoiceState, form: FormData): Promise<ChoiceState> {
  const mode = text(form, "mode");
  if (!isAutonomyMode(mode)) return { code: "invalid", done: null };
  const typed = text(form, "samplePercent");
  const percent = mode === "sampled" ? Number(typed) : null;
  if (percent !== null && (!Number.isInteger(percent) || percent < 1 || percent > 100)) {
    return { code: "sample_invalid", done: null };
  }
  const saved = await setAutonomy({ decision: text(form, "decision"), mode, samplePercent: percent });
  if (!saved.ok) return { code: saved.code, done: null };
  revalidatePath("/settings/autonomia");
  return { code: null, done: saved.data.changed ? "changed" : "unchanged" };
}
