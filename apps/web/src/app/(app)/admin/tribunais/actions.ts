"use server";

// The operator's acts on the court screens (parity TB-108, TB-093): the ways OneJur files there with the court's rule
// read, and a path it learned retired, confirmed in its dialog. admin refuses anyone who is not an operator at aal2.
import { revalidatePath } from "next/cache";
import {
  askXray,
  readXray,
  retireScreenMap,
  saveScreenSystem,
  type XrayCounts,
} from "../../../../domains/tribunais/index.ts";

export interface ScreenState {
  code: string | null;
  saved: boolean;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveScreenAction(key: string, _previous: ScreenState, form: FormData): Promise<ScreenState> {
  const ways = form.getAll("ways").filter((value): value is string => typeof value === "string");
  const done = await saveScreenSystem({
    key,
    ways,
    ruleNote: text(form, "rule_note"),
    ruleReadOn: text(form, "rule_read_on") || null,
    asksContact: form.get("asks_contact") === "on",
  });
  if (!done.ok) return { code: done.code, saved: false };
  revalidatePath("/admin/tribunais");
  return { code: null, saved: true };
}

export async function retireMapAction(map: string): Promise<{ code: string | null }> {
  const done = await retireScreenMap({ map });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/tribunais");
  return { code: null };
}

export async function askXrayAction(
  uf: string,
  number: string,
  days: number,
): Promise<{ code: string | null; id?: string }> {
  const done = await askXray({ uf, number, days });
  return done.ok ? { code: null, id: done.data.id } : { code: done.code };
}

export async function readXrayAction(
  id: string,
): Promise<{ code: string | null; state?: string; counts?: XrayCounts | null; failure?: string | null }> {
  const done = await readXray({ id });
  if (!done.ok) return { code: done.code };
  return {
    code: null,
    state: done.data.xray?.state,
    counts: done.data.xray?.counts ?? null,
    failure: done.data.xray?.failure,
  };
}
