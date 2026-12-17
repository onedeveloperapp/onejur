"use server";

// The acts of the Atendente page (parity AT-025, AT-028, ID-035): the assistant's name, the firm's profile in force and
// the colleagues outside the firm, through the attendance's and the identity's commands, which the database checks
// again.
import { revalidatePath } from "next/cache";
import {
  removeColleague,
  saveAttendant,
  saveColleague,
  saveFirmMessage,
  saveMeetingHours,
  sayToAttendantTest,
  type MeetingSpan,
} from "../../../../../domains/atendimento/index.ts";
import { savePersonality } from "../../../../../domains/identidade/index.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

const settle = (done: { ok: true } | { ok: false; code: string }): Outcome => {
  if (done.ok) revalidatePath("/atendimento/atendente");
  return done.ok ? { ok: true } : { ok: false, code: done.code };
};

export async function saveAttendantAction(name: string): Promise<Outcome> {
  return settle(await saveAttendant({ name }));
}

/** The firm's profile in force, written over in place (ID-035): it is in force at once, checked again by the database. */
export async function saveProfileAction(version: string, profile: unknown): Promise<Outcome> {
  return settle(await savePersonality({ version, profile }));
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

/** A message on the attendant's test phone (AT-038): nothing to revalidate, the phone waits for the answer itself. */
export async function sayToAttendantTestAction(
  test: string | null,
  text: string,
  caseId: string | null,
): Promise<{ ok: true; id: string } | { ok: false; code: string }> {
  const done = await sayToAttendantTest({ test, text, case: caseId });
  return done.ok ? { ok: true, id: done.data.id } : { ok: false, code: done.code };
}
