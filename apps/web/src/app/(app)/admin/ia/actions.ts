"use server";

// The operator's acts in the console of AI (parity IA-016, IA-017, IA-020, IA-073): a task's ceiling and a decision's
// hold, each confirmed in its dialog with the note it asks for; the exchange rate and a model's price, from their
// forms, the numbers typed in the Brazilian way ("5,42"). Admin refuses anyone who is not an operator at aal2.
import { revalidatePath } from "next/cache";
import { holdDecision, requestAiCheck, setAiPrice, setTaskCeiling, setUsdBrl } from "../../../../domains/ia/index.ts";

export interface ConsoleFormState {
  code: string | null;
  outcome: "changed" | "unchanged" | null;
}

function settled(result: { ok: boolean; code?: string }): { code: string | null } {
  if (!result.ok) return { code: result.code ?? "failed" };
  revalidatePath("/admin/ia");
  return { code: null };
}

/** The ceiling chosen in the dialog: "autonomous", "approval", or "sampled:25". */
export async function ceilingAction(task: string, value?: string, note?: string): Promise<{ code: string | null }> {
  const [ceiling, share] = (value ?? "").split(":");
  if (ceiling !== "autonomous" && ceiling !== "sampled" && ceiling !== "approval") return { code: "ceiling_invalid" };
  const percent = ceiling === "sampled" ? Number(share) : null;
  if (percent !== null && !Number.isInteger(percent)) return { code: "ceiling_invalid" };
  return settled(await setTaskCeiling({ task, ceiling, percent, note: note ?? "" }));
}

/** The executor's check in the firm chosen in the dialog. */
export async function checkAction(firm?: string): Promise<{ code: string | null }> {
  if (!firm) return { code: "firm_not_found" };
  return settled(await requestAiCheck({ firm }));
}

export async function holdAction(
  decision: string,
  hold: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(await holdDecision({ decision, hold, note: note ?? "" }));
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** "5,42", "0.1" or "1.000,5" as a number; "" is none; anything else is undefined (refused). */
function decimal(typed: string): number | null | undefined {
  const plain = typed.replace(/\s/gu, "");
  if (plain === "") return null;
  const normal = plain.includes(",") ? plain.replace(/\./gu, "").replace(",", ".") : plain;
  if (!/^\d{1,4}(?:\.\d{1,6})?$/u.test(normal)) return undefined;
  return Number(normal);
}

export async function rateAction(_previous: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const rate = decimal(text(form, "rate"));
  if (rate === null || rate === undefined || rate <= 0) return { code: "rate_invalid", outcome: null };
  const saved = await setUsdBrl({ rate, note: text(form, "note") });
  if (!saved.ok) return { code: saved.code, outcome: null };
  revalidatePath("/admin/ia");
  return { code: null, outcome: saved.data.changed ? "changed" : "unchanged" };
}

export async function priceAction(_previous: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const prices = ["in", "out", "cacheRead", "cacheWrite"].map((name) => decimal(text(form, name)));
  const [input, output, cacheRead, cacheWrite] = prices;
  if (prices.includes(undefined) || input == null || output == null) return { code: "price_invalid", outcome: null };
  const saved = await setAiPrice({
    model: text(form, "model").toLowerCase(),
    in: input,
    out: output,
    cacheRead: cacheRead ?? null,
    cacheWrite: cacheWrite ?? null,
    source: text(form, "source"),
    note: text(form, "note"),
  });
  if (!saved.ok) return { code: saved.code, outcome: null };
  revalidatePath("/admin/ia");
  return { code: null, outcome: saved.data.changed ? "changed" : "unchanged" };
}
