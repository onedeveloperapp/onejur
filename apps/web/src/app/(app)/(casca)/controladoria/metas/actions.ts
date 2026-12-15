"use server";

// The closing goals saved, archived and brought back by who manages them (parity TR-056); the page reads them again.
// A refusal comes back as its code, with the field it is about, so the panel says it beside what was typed.
import { revalidatePath } from "next/cache";
import { archiveClosingGoal, goalViewOf, saveClosingGoal } from "../../../../../domains/gestao/index.ts";

type SaveState = { code: string | null; field: string | null; view: string | null };

const FIELD: Record<string, string> = {
  period: "period",
  startsOn: "period",
  endsOn: "period",
  target: "target",
  case_type: "caseType",
  caseType: "caseType",
};

export async function saveGoalAction(_previous: SaveState, form: FormData): Promise<SaveState> {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const target = Number(text("target"));
  const input = {
    id: text("id") || null,
    startsOn: text("startsOn"),
    endsOn: text("endsOn"),
    area: text("area") || null,
    caseType: text("caseType") || null,
    target: Number.isInteger(target) ? target : 0,
  };
  const saved = await saveClosingGoal(input);
  if (!saved.ok) {
    const field = saved.code === "invalid" ? (Object.keys(saved.fields ?? {})[0] ?? null) : saved.code;
    const code = saved.code === "invalid" ? (field ? (FIELD[field] ?? "invalid") : "invalid") : saved.code;
    return { code, field: field ? (FIELD[field] ?? null) : null, view: null };
  }
  revalidatePath("/controladoria/metas");
  revalidatePath("/controladoria");
  return { code: null, field: null, view: goalViewOf(input.startsOn, input.endsOn) };
}

export async function archiveGoalAction(input: {
  id: string;
  archive: boolean;
  reason: string | null;
}): Promise<{ code: string | null }> {
  const done = await archiveClosingGoal(input);
  if (!done.ok) return { code: done.code === "invalid" ? "reason" : done.code };
  revalidatePath("/controladoria/metas");
  revalidatePath("/controladoria");
  return { code: null };
}
