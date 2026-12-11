"use server";

// The operator changes the platform's configuration (parity OP-025; rule 4): one number at a time, and the channels
// of OneJur's own support (parity ID-069).
import { revalidatePath } from "next/cache";
import { saveSetting, saveSupportChannels } from "../../../../domains/operador/index.ts";

export interface SettingState {
  code: string | null;
  saved: boolean;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveSettingAction(key: string, _previous: SettingState, form: FormData): Promise<SettingState> {
  const typed = text(form, "value");
  if (!/^\d{1,6}$/u.test(typed)) return { code: "setting_invalid", saved: false };
  const done = await saveSetting({ key, value: Number(typed) });
  if (!done.ok) return { code: done.code, saved: false };
  revalidatePath("/admin/configuracoes");
  return { code: null, saved: true };
}

export async function saveSupportAction(_previous: SettingState, form: FormData): Promise<SettingState> {
  const done = await saveSupportChannels({ whatsapp: text(form, "whatsapp"), email: text(form, "email") });
  if (!done.ok) return { code: done.code, saved: false };
  revalidatePath("/admin/configuracoes");
  return { code: null, saved: true };
}
