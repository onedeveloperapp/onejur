"use server";

// The acts of the ready answers (parity AT-056): kept, changed or removed through the attendance's commands, which the
// database checks again.
import { revalidatePath } from "next/cache";
import { removeQuickReply, saveQuickReply } from "../../../../../domains/atendimento/index.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

export async function saveQuickReplyAction(id: string | null, shortcut: string, body: string): Promise<Outcome> {
  const done = await saveQuickReply({ id, shortcut, body });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/settings/mensagens");
  return { ok: true };
}

export async function removeQuickReplyAction(id: string): Promise<{ code: string | null }> {
  const done = await removeQuickReply({ id });
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/mensagens");
  return { code: null };
}
