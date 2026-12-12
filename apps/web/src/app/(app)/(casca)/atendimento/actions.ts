"use server";

// The acts of the attendance (parity AT-013, AT-020): a person writes to a client, takes a conversation from OneJur or
// gives it back, through the attendance's commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { addNote, holdConversation, sendMessage } from "../../../../domains/atendimento/index.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

export async function sendMessageAction(conversation: string, body: string): Promise<Outcome> {
  const done = await sendMessage({ conversation, body });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

export async function holdAction(conversation: string, hold: "take" | "give_back" | "read"): Promise<Outcome> {
  const done = await holdConversation({ conversation, hold });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

export async function noteAction(conversation: string, body: string, mentions: string[]): Promise<Outcome> {
  const done = await addNote({ conversation, body, mentions });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}
