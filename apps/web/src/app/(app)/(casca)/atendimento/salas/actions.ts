"use server";

// The acts of the team's rooms (parity AT-055), through the attendance's commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { archiveRoom, postInRoom, readRoom, saveRoom } from "../../../../../domains/atendimento/index.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

const settle = (done: { ok: true } | { ok: false; code: string }): Outcome => {
  if (done.ok) revalidatePath("/atendimento/salas");
  return done.ok ? { ok: true } : { ok: false, code: done.code };
};

/** A room created or changed: its id, for the page to open it and say so above the list. */
export async function saveRoomAction(
  room: string | null,
  name: string,
  members: string[],
): Promise<{ ok: true; id: string } | { ok: false; code: string }> {
  const done = await saveRoom({ room, name, members });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento/salas");
  return { ok: true, id: done.data.id };
}

/** A room archived with why, or brought back, from the "⋯" of the room (its dialog asks the reason). */
export async function archiveRoomAction(
  room: string,
  archive: boolean,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  const done = await archiveRoom({ room, archive, reason: reason ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath("/atendimento/salas");
  return { code: null };
}

export async function postAction(room: string, body: string, mentions: string[]): Promise<Outcome> {
  return settle(await postInRoom({ room, body, mentions }));
}

export async function readRoomAction(room: string): Promise<Outcome> {
  return settle(await readRoom({ room }));
}
