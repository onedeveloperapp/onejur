// A person's calendar link (parity TR-045), which the iPhone, Outlook and Google subscribe to. Public: a calendar
// program has no session, and the token in the address is the only credential; OneJur keeps only its SHA-256, so a
// link that was ended, replaced, or whose person left the firm answers 404. The events name the act or "Prazo" and
// the case's number, never anybody of the case.
import { NextResponse } from "next/server";
import {
  agendaAddDays,
  agendaEvents,
  agendaSay,
  agendaWords,
  readAgendaItems,
  readCalendarFeed,
  todayInBrasilia,
  writeIcs,
} from "../../../../../domains/agenda/index.ts";
import { requestOrigin } from "../../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const NONE = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/iu, "");
  if (!/^[A-Za-z0-9_-]{24,64}$/u.test(token)) return new NextResponse("Not found", { status: 404, headers: NONE });
  const feed = await readCalendarFeed(token).catch(() => undefined);
  if (feed === undefined) return new NextResponse("Unavailable", { status: 503, headers: NONE });
  if (feed === null) return new NextResponse("Not found", { status: 404, headers: NONE });
  const now = new Date();
  const today = todayInBrasilia(now);
  const userId = typeof feed.user_id === "string" ? feed.user_id : "";
  const events = agendaEvents(
    readAgendaItems(feed),
    feed.whole_firm === true ? { kind: "all" } : { kind: "person", id: userId },
    { from: agendaAddDays(today, -30), to: agendaAddDays(today, 180) },
    await requestOrigin(),
    now,
    agendaSay,
  );
  return new NextResponse(writeIcs(agendaWords("ics.name"), events), {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="agenda.ics"',
      "cache-control": "private, max-age=900",
      "x-robots-tag": "noindex",
      "referrer-policy": "no-referrer",
    },
  });
}
