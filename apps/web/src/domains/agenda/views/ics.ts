// A person's calendar link (parity TR-045; carried as it is from the old lib/agenda/ics.ts) as an iCalendar file
// (RFC 5545), which the iPhone, Outlook and Google subscribe to: each fatal and internal deadline a whole-day event,
// each hearing at its moment in UTC (so every calendar shows it in its own zone, Manaus's included), a cancelled one
// kept as cancelled. An event names the act or "Prazo" and the case's number, never anybody of the case. Pure.
import { formatCnj } from "@onejur/rules/cnj";
import {
  addDays,
  agendaEntries,
  type AgendaItems,
  type AgendaPerson,
  caseWords,
  entryCase,
  entryId,
  HEARING_MINUTES,
  hearingCancelled,
  outsideName,
  type Say,
  zoneWords,
} from "./agenda.ts";

export interface IcsEvent {
  uid: string;
  summary: string;
  description: string | null;
  url: string | null;
  /** A whole day ("2026-11-12"), or a moment with its end (ISO). */
  when: { day: string } | { start: string; end: string };
  cancelled: boolean;
  stamp: string;
}

const escape = (value: string): string =>
  value.replace(/\\/gu, "\\\\").replace(/;/gu, "\\;").replace(/,/gu, "\\,").replace(/\r?\n/gu, "\\n");

const compactDay = (day: string): string => day.replace(/-/gu, "");
const compactMoment = (at: string): string =>
  new Date(at)
    .toISOString()
    .replace(/[-:]/gu, "")
    .replace(/\.\d{3}Z$/u, "Z");

/** A content line folded at 75 octets, as the format asks (a fold never splits a character). */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += character;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function writeIcs(name: string, events: readonly IcsEvent[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OneJur//Agenda//PT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(name)}`,
    "X-WR-TIMEZONE:America/Sao_Paulo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const event of events) {
    lines.push("BEGIN:VEVENT", `UID:${escape(event.uid)}`, `DTSTAMP:${compactMoment(event.stamp)}`);
    if ("day" in event.when) {
      lines.push(
        `DTSTART;VALUE=DATE:${compactDay(event.when.day)}`,
        `DTEND;VALUE=DATE:${compactDay(addDays(event.when.day, 1))}`,
      );
      lines.push("TRANSP:TRANSPARENT");
    } else {
      lines.push(`DTSTART:${compactMoment(event.when.start)}`, `DTEND:${compactMoment(event.when.end)}`);
    }
    lines.push(`SUMMARY:${escape(event.summary)}`);
    if (event.description) lines.push(`DESCRIPTION:${escape(event.description)}`);
    if (event.url) lines.push(`URL:${escape(event.url)}`);
    lines.push(`STATUS:${event.cancelled ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/**
 * The events of a person's link: the items they answer for (or the whole firm's, for who reads it whole), from the
 * days the feed read. The address of the case in OneJur goes in each event, and OneJur and the e-mail of the morning
 * are what count: a calendar may take hours to show a change.
 */
export function agendaEvents(
  items: AgendaItems,
  person: AgendaPerson,
  range: { from: string; to: string },
  origin: string,
  now: Date,
  say: Say,
): IcsEvent[] {
  const stamp = now.toISOString();
  return agendaEntries(items, person, range.from, range.to).map((entry): IcsEvent => {
    const { caseId, caseNumber, cnj } = entryCase(entry);
    const url = caseId ? `${origin}/casos/${caseId}` : null;
    const summary = [outsideName(entry, say), caseWords(caseNumber, say)].filter(Boolean).join(" · ");
    const lawsuit = cnj ? say("ics.lawsuit", { cnj: formatCnj(cnj) ?? cnj }) : null;
    const open = url ? say("ics.open", { url }) : null;
    const uid = `${entryId(entry).replace(":", "-")}@onejur-agenda`;
    if (entry.kind === "hearing") {
      const start = entry.hearing.startsAt;
      const end = new Date(Date.parse(start) + HEARING_MINUTES * 60_000).toISOString();
      const zone = zoneWords(entry.hearing.timeZone, say);
      return {
        uid,
        summary,
        description: [
          lawsuit,
          say(`ics.mode.${entry.hearing.mode}`),
          zone ? say("ics.court_hour", { time: entry.time, zone }) : null,
          open,
        ]
          .filter(Boolean)
          .join("\n"),
        url,
        when: { start, end },
        cancelled: hearingCancelled(entry.hearing),
        stamp,
      };
    }
    // A session at a known hour is an event of that hour; the limit to register says its hour in words.
    if (entry.kind === "session" && entry.time) {
      const start = new Date(`${entry.day}T${entry.time}:00-03:00`).toISOString();
      const end = new Date(Date.parse(start) + HEARING_MINUTES * 60_000).toISOString();
      return {
        uid,
        summary,
        description: [lawsuit, open].filter(Boolean).join("\n"),
        url,
        when: { start, end },
        cancelled: false,
        stamp,
      };
    }
    return {
      uid,
      summary,
      description: [
        lawsuit,
        entry.kind === "oral" && entry.time ? say("ics.oral_until", { time: entry.time }) : null,
        open,
      ]
        .filter(Boolean)
        .join("\n"),
      url,
      when: { day: entry.day },
      cancelled: false,
      stamp,
    };
  });
}
