"use server";

// The acts of the Atendente page (parity AT-025, AT-028): the assistant's name and the colleagues outside the firm,
// through the attendance's commands, which the database checks again.
import { revalidatePath } from "next/cache";
import {
  removeColleague,
  saveAttendant,
  saveColleague,
  saveFirmMessage,
  saveMeetingHours,
  type MeetingSpan,
} from "../../../../../domains/atendimento/index.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

const settle = (done: { ok: true } | { ok: false; code: string }): Outcome => {
  if (done.ok) revalidatePath("/atendimento/atendente");
  return done.ok ? { ok: true } : { ok: false, code: done.code };
};

export async function saveAttendantAction(name: string): Promise<Outcome> {
  return settle(await saveAttendant({ name }));
}

export interface ColleagueInput {
  id: string | null;
  name: string;
  oabUf: string;
  oabNumber: string;
  city: string;
  phone: string;
  email: string;
  areas: string[];
  aware: boolean;
}

export async function saveColleagueAction(input: ColleagueInput): Promise<Outcome> {
  return settle(await saveColleague(input));
}

export async function removeColleagueAction(id: string): Promise<{ code: string | null }> {
  const done = await removeColleague({ id });
  if (!done.ok) return { code: done.code };
  revalidatePath("/atendimento/atendente");
  return { code: null };
}

export async function saveMeetingHoursAction(input: {
  user: string;
  minutes: number;
  gap: number;
  mode: "call" | "video" | "office";
  link: string;
  spans: MeetingSpan[];
}): Promise<Outcome> {
  return settle(await saveMeetingHours(input));
}

export async function saveFirmMessageAction(key: string, body: string): Promise<Outcome> {
  return settle(await saveFirmMessage({ key, body }));
}
