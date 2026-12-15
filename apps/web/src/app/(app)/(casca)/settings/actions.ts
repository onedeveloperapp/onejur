"use server";

// The acts of "Perfil" (parity ID-039): each calls the identity domain's command, which the database checks again, and
// reads the settings again. Leaving the firm takes the person to /comecar.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  leaveFirm,
  setMyNews,
  setMyProfile,
  setMyTeamWhatsapp,
  setMyWhatsapp,
} from "../../../../domains/identidade/index.ts";
import { removePushDevice, savePushDevice } from "../../../../domains/atendimento/index.ts";

export interface SaveState {
  code: string | null;
  /** Saved, or nothing changed; null before the first send. */
  outcome: "changed" | "unchanged" | null;
}

function settled(result: { ok: true; data: { changed: boolean } } | { ok: false; code: string }): SaveState {
  if (!result.ok) return { code: result.code, outcome: null };
  if (result.data.changed) {
    revalidatePath("/settings", "layout");
    revalidatePath("/admin/conta");
  }
  return { code: null, outcome: result.data.changed ? "changed" : "unchanged" };
}

export async function saveProfileAction(_previous: SaveState, form: FormData): Promise<SaveState> {
  return settled(
    await setMyProfile({ name: String(form.get("name") ?? ""), timeZone: String(form.get("timeZone") ?? "") }),
  );
}

export async function saveWhatsappAction(_previous: SaveState, form: FormData): Promise<SaveState> {
  return settled(await setMyWhatsapp({ phone: String(form.get("whatsapp") ?? "") }));
}

export async function setNewsAction(on: boolean): Promise<SaveState> {
  return settled(await setMyNews({ on }));
}

export async function setTeamWhatsappAction(on: boolean): Promise<SaveState> {
  return settled(await setMyTeamWhatsapp({ on }));
}

export async function leaveAction(): Promise<{ code: string | null }> {
  const result = await leaveFirm({});
  if (!result.ok) return { code: result.code };
  redirect("/comecar");
}

/** The browser's notices on this device turned on or off (parity AT-054). */
export async function pushDeviceAction(input: {
  on: boolean;
  endpoint: string;
  p256dh: string;
  auth: string;
  label: string;
}): Promise<{ ok: boolean }> {
  const done = input.on
    ? await savePushDevice({ endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth, label: input.label })
    : await removePushDevice({ endpoint: input.endpoint });
  return { ok: done.ok };
}
