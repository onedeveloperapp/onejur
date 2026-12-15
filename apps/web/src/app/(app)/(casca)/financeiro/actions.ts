"use server";

// The acts of the books' base pages (FI-001 to FI-011): opening the books, the levels, the registers and the entries,
// each through the books' commands, which the database checks again. Every page of the books is read again after an
// act; the live mark `financeiro` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  archiveRegister,
  cancelEntry,
  openBooks,
  saveAccount,
  saveCategory,
  saveCostCenter,
  saveEntry,
  setBooksAccess,
  setMoneyApart,
} from "../../../../domains/financeiro/index.ts";

export interface ActState {
  code: string | null;
  done: boolean;
}

function settled(result: { ok: true } | { ok: false; code: string }): ActState {
  if (!result.ok) return { code: result.code, done: false };
  revalidatePath("/financeiro", "layout");
  return { code: null, done: true };
}

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
const orNull = (value: string) => (value === "" ? null : value);

export async function openBooksAction(firstDay: string): Promise<ActState> {
  return settled(await openBooks({ firstDay }));
}

export async function setAccessAction(user: string, level: string): Promise<ActState> {
  return settled(await setBooksAccess({ user, level }));
}

/** An account written from a form: its cents arrive already read from what the person typed (centsOf in the island). */
export async function saveAccountAction(
  id: string | null,
  fields: {
    kind: string;
    name: string;
    institution: string;
    number_tail: string;
    opening_cents: number;
    closing_day: number | null;
    due_day: number | null;
  },
): Promise<ActState & { id: string | null }> {
  const result = await saveAccount({ id, fields });
  return { ...settled(result), id: result.ok ? result.data.id : null };
}

export async function saveCategoryAction(_previous: ActState, form: FormData): Promise<ActState> {
  return settled(
    await saveCategory({
      id: orNull(text(form, "id")),
      kind: text(form, "kind"),
      name: text(form, "name"),
      dre: orNull(text(form, "dre")),
      dfc: orNull(text(form, "dfc")),
    }),
  );
}

export async function saveCenterAction(_previous: ActState, form: FormData): Promise<ActState> {
  return settled(await saveCostCenter({ id: orNull(text(form, "id")), name: text(form, "name") }));
}

export async function archiveAction(what: string, id: string, _value?: string, note?: string): Promise<ActState> {
  return settled(await archiveRegister({ what, id, reason: note ?? "" }));
}

export async function restoreAction(what: string, id: string): Promise<ActState> {
  return settled(await archiveRegister({ what, id, reason: null }));
}

/** A new entry from the panel: the cents read from what the person typed in the island. */
export async function saveEntryAction(fields: Record<string, unknown>): Promise<ActState & { fields?: string[] }> {
  const result = await saveEntry(fields);
  if (!result.ok) return { code: result.code, done: false, fields: result.fields ? Object.keys(result.fields) : [] };
  revalidatePath("/financeiro", "layout");
  return { code: null, done: true };
}

export async function cancelEntryAction(id: string, _value?: string, note?: string): Promise<ActState> {
  return settled(await cancelEntry({ id, reason: note ?? "" }));
}

export async function apartAction(id: string, apart: boolean): Promise<ActState> {
  return settled(await setMoneyApart({ id, apart }));
}
