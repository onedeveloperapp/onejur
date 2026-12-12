"use server";

// The acts of the team's rooms (parity AT-055), through the attendance's commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { archiveRoom, postInRoom, readRoom, saveRoom } from "../../../../../domains/atendimento/index.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

const settle = (done: { ok: true } | { ok: false; code: string }): Outcome => {
  if (done.ok) revalidatePath("/atendimento/salas");
  return done.ok ? { ok: true } : { ok: false, code: done.code };
};

export async function saveRoomAction(room: string | null, name: string, members: string[]): Promise<Outcome> {
  return settle(await saveRoom({ room, name, members }));
}

export async function archiveRoomAction(room: string, archive: boolean, reason: string): Promise<Outcome> {
  return settle(await archiveRoom({ room, archive, reason }));
}

export async function postAction(room: string, body: string, mentions: string[]): Promise<Outcome> {
  return settle(await postInRoom({ room, body, mentions }));
}

export async function readRoomAction(room: string): Promise<Outcome> {
  return settle(await readRoom({ room }));
}
