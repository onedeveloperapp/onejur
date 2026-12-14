"use server";

// The acts of the Agenda (parity TR-041, TR-043 to TR-045): a deadline or a hearing written for a case, through the
// courts' own commands (never a hearing on a day already past); a publication that owes a hearing answered with it, or
// said to need none; the person's e-mail of the morning on or off; their calendar link made or ended. Each answers
// with the words of what came of it, said where the person acted.
import { revalidatePath } from "next/cache";
import {
  agendaHas,
  agendaWords,
  endCalendarLink,
  setMorningEmail,
  startCalendarLink,
  todayInBrasilia,
  type AddOutcome,
  type DeadlineAsk,
  type HearingAsk,
  type LinkOutcome,
} from "../../../../domains/agenda/index.ts";
import {
  saveDeadline,
  saveHearing,
  settlePublicationDeadline,
  tribunaisRefusal,
} from "../../../../domains/tribunais/index.ts";
import { requestOrigin } from "../../../../infra/session.ts";

/** The words of a refusal: the Agenda's own, else the courts' (whose commands refused it). */
function refused(code: string): AddOutcome {
  const key = `error.${code}`;
  return { ok: false, said: agendaHas(key) ? agendaWords(key) : tribunaisRefusal(code) };
}

const done = (ok: boolean, code: string | null): AddOutcome => {
  if (!ok) return refused(code ?? "failed");
  revalidatePath("/agenda");
  return { ok: true };
};

export async function saveDeadlineAction(input: DeadlineAsk): Promise<AddOutcome> {
  const r = await saveDeadline({
    lawsuit: input.lawsuit,
    act: input.act,
    title: input.act ? "" : input.title,
    days: input.act ? null : input.days,
    counting: input.act ? null : input.counting,
    startOn: input.startOn,
    publication: null,
  });
  return done(r.ok, r.ok ? null : r.code);
}

export async function saveHearingAction(input: HearingAsk): Promise<AddOutcome> {
  // A hearing is never written for a day already past (TR-041), whatever the browser sent.
  if (typeof input.day !== "string" || input.day < todayInBrasilia(new Date())) return refused("past_day");
  const r = await saveHearing({
    lawsuit: input.lawsuit,
    hearing: null,
    kind: input.kind,
    day: input.day,
    time: input.time,
    mode: input.mode,
    place: input.place,
    link: input.link,
    publication: input.publication,
  });
  return done(r.ok, r.ok ? null : r.code);
}

export async function settleAction(publication: string, reason: string): Promise<AddOutcome> {
  const r = await settlePublicationDeadline({ publication, deadline: null, reason });
  return done(r.ok, r.ok ? null : r.code);
}

export async function morningAction(on: boolean): Promise<AddOutcome> {
  const r = await setMorningEmail({ on: on === true });
  return done(r.ok, r.ok ? null : r.code);
}

/** The person's calendar link: its address, shown this once (OneJur keeps only the hash of its token). */
export async function startLinkAction(): Promise<LinkOutcome> {
  const r = await startCalendarLink({});
  if (!r.ok) return refused(r.code) as LinkOutcome;
  const url = `${await requestOrigin()}/api/agenda/ics/${r.data.token}.ics`;
  return { ok: true, url, webcal: url.replace(/^https?:/u, "webcal:") };
}

export async function endLinkAction(): Promise<AddOutcome> {
  const r = await endCalendarLink({});
  return done(r.ok, r.ok ? null : r.code);
}
