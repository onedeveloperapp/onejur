// How each calendar of the Agenda is drawn and named on the firm's own screens (parity TR-040; the canvas the owner
// approved on 2026-12-04): its colour, from the tokens (rule 13: a hue on the dot, the bar and the fill, the words in
// the text colours), and an item's title, where the typed title of a deadline may be read, since this is the firm's
// own screen. Red is only the fatal deadline past its day. Pure, and safe in an island: the words come in a map the
// server filled (`IslandWords`), with only the island's own values left to fill.
import { formatCnj } from "@onejur/rules/cnj";
import { fillTemplate } from "../../../ui/fill-template.ts";
import type { AgendaCalendar, AgendaBand, CalendarItem } from "./calendars.ts";
import { localOf } from "./agenda.ts";
import type { AgendaKey } from "./words.ts";

/** The island's words: the keys of its namespace (cal.*), the product's name already in place. */
export type IslandWords = Partial<Record<AgendaKey, string>>;

/** A word of the island, with its values: an absent key is no word, never the key on screen. */
export const wordOf =
  (words: IslandWords) =>
  (key: AgendaKey, values: Readonly<Record<string, string | number>> = {}): string =>
    fillTemplate(words[key] ?? "", values);

export type Word = ReturnType<typeof wordOf>;

export const CALENDAR_LOOK: Record<AgendaCalendar, { dot: string; mark: string; block: string; band: string }> = {
  prazos: {
    dot: "bg-[hsl(var(--accent-3))]",
    mark: "border-[hsl(var(--accent-3))]",
    block: "border-[hsl(var(--accent-3))] bg-[hsl(var(--accent-3)/0.12)] hover:bg-[hsl(var(--accent-3)/0.2)]",
    band: "",
  },
  audiencias: {
    dot: "bg-primary",
    mark: "border-primary",
    block: "border-primary bg-primary-tint hover:bg-primary/20",
    band: "",
  },
  reunioes: {
    dot: "bg-[hsl(var(--accent-2))]",
    mark: "border-[hsl(var(--accent-2))]",
    block: "border-[hsl(var(--accent-2))] bg-[hsl(var(--accent-2)/0.12)] hover:bg-[hsl(var(--accent-2)/0.2)]",
    band: "",
  },
  publicacoes: {
    dot: "bg-[hsl(var(--accent-1))]",
    mark: "border-[hsl(var(--accent-1))]",
    block: "border-[hsl(var(--accent-1))] bg-[hsl(var(--accent-1)/0.12)] hover:bg-[hsl(var(--accent-1)/0.2)]",
    band: "",
  },
  tarefas: {
    dot: "bg-text-secondary-dark",
    mark: "border-text-secondary-dark",
    block: "border-text-secondary-dark bg-grey-25 hover:bg-grey-50",
    band: "",
  },
  conteudo: {
    dot: "bg-[hsl(var(--accent-4))]",
    mark: "border-[hsl(var(--accent-4))]",
    block: "border-[hsl(var(--accent-4))] bg-[hsl(var(--accent-4)/0.12)] hover:bg-[hsl(var(--accent-4)/0.2)]",
    band: "",
  },
  recesso: {
    dot: "bg-grey-300",
    mark: "border-grey-300",
    block: "border-grey-300 bg-grey-50",
    band: "bg-grey-50 text-text-secondary-dark",
  },
};

/** The calendar's look of an item, the fatal deadline past its day in the tone of risk. */
export function lookOf(item: CalendarItem): { dot: string; block: string } {
  if (item.overdue) return { dot: "bg-error", block: "border-error bg-error-tint hover:bg-error-tint" };
  return CALENDAR_LOOK[item.calendar];
}

/** The title of an item on the firm's screens: what it is, in a few words. */
export function itemTitle(item: CalendarItem, w: Word): string {
  const source = item.source;
  if (source.kind === "publication") {
    const p = source.publication;
    return [p.kind || w("cal.publication"), p.documentType].filter(Boolean).join(" · ");
  }
  if (source.kind === "meeting") {
    return source.meeting.contact ? w("cal.meeting_with", { name: source.meeting.contact }) : w("cal.meeting");
  }
  if (source.kind === "task") return source.task.title || w("cal.task");
  if (source.kind === "content") return source.piece.title || w("cal.content");
  const entry = source.entry;
  if (entry.kind === "fatal") {
    return w(item.overdue ? "cal.fatal_late" : "cal.fatal", { title: entry.deadline.title || w("cal.deadline") });
  }
  if (entry.kind === "internal") return w("cal.internal", { title: entry.deadline.title || w("cal.deadline") });
  if (entry.kind === "hearing") {
    const name = w(`cal.hearing.${entry.hearing.kind}`);
    return entry.hearing.status === "cancelled" ? w("cal.cancelled", { name }) : name;
  }
  if (entry.kind === "oral") return w("cal.oral");
  return w(`cal.session.${entry.session.kind}`);
}

/** What an item says under its title in the day panel: its state, who goes, how it went. */
export function itemNotes(item: CalendarItem, w: Word): string[] {
  const source = item.source;
  if (source.kind === "publication") return [w(`cal.asks.${source.asks}`)];
  if (source.kind === "task") return [w(source.task.done ? "cal.task_done" : "cal.task_open")];
  if (source.kind === "content") {
    return [w(`cal.content_status.${source.piece.status}`), source.piece.areaName ?? ""].filter(Boolean);
  }
  if (source.kind === "meeting") {
    const m = source.meeting;
    return [
      w(`cal.meeting_mode.${m.mode}`),
      m.status === "done" ? w(m.outcome ? `cal.meeting_outcome.${m.outcome}` : "cal.meeting_done") : "",
    ].filter(Boolean);
  }
  const entry = source.entry;
  if (entry.kind === "fatal" || entry.kind === "internal") {
    const d = entry.deadline;
    return [
      w(`cal.deadline_status.${d.status}`),
      entry.kind === "internal" ? w("cal.internal_of", { day: shortDay(d.day) }) : "",
      entry.kind === "fatal" && d.internalOn ? w("cal.internal_on", { day: shortDay(d.internalOn) }) : "",
    ].filter(Boolean);
  }
  if (entry.kind === "hearing") {
    const h = entry.hearing;
    const local = localOf(h.startsAt, h.timeZone);
    const zone = h.timeZone === "America/Sao_Paulo" ? "" : (h.timeZone.split("/").pop() ?? "").replace(/_/gu, " ");
    return [
      zone ? w("cal.at_zone", { time: local.time, zone }) : w("cal.at", { time: local.time }),
      w(`cal.mode.${h.mode}`),
      h.place ?? "",
      h.attendee ? w("cal.attendee", { name: h.attendee }) : w("cal.attendee_none"),
      h.status === "held" ? w("cal.held") : "",
    ].filter(Boolean);
  }
  const s = entry.session;
  if (entry.kind === "oral") {
    return [entry.time ? w("cal.oral_until", { time: entry.time }) : w("cal.oral_day")];
  }
  return [s.startsAt ? w("cal.at", { time: s.startsAt }) : "", w(`cal.oral.${s.oral}`)].filter(Boolean);
}

/** The case and the lawsuit of an item as the firm reads them: "Caso 12 · 0000001-88.2099.8.09.0001". */
export function itemCaseLine(item: CalendarItem, w: Word): string {
  const source = item.source;
  const caseNumber =
    source.kind === "publication"
      ? source.publication.caseNumber
      : source.kind === "meeting"
        ? source.meeting.caseNumber
        : source.kind === "task"
          ? source.task.caseNumber
          : source.kind === "content"
            ? null
            : source.entry.kind === "hearing"
              ? source.entry.hearing.caseNumber
              : source.entry.kind === "fatal" || source.entry.kind === "internal"
                ? source.entry.deadline.caseNumber
                : source.entry.session.caseNumber;
  const cnj =
    source.kind === "publication"
      ? source.publication.cnj
      : source.kind === "meeting" || source.kind === "task" || source.kind === "content"
        ? ""
        : source.entry.kind === "hearing"
          ? source.entry.hearing.cnj
          : source.entry.kind === "fatal" || source.entry.kind === "internal"
            ? source.entry.deadline.cnj
            : source.entry.session.cnj;
  return [caseNumber !== null ? w("cal.case", { number: caseNumber }) : "", cnj ? (formatCnj(cnj) ?? cnj) : ""]
    .filter(Boolean)
    .join(" · ");
}

/** A band's words: the suspension of the code with its end, a holiday's name, a court's act with its courts. */
export function bandWords(band: AgendaBand, w: Word): string {
  if (band.kind === "suspension") return w("cal.band_suspension", { until: shortDay(band.until ?? band.to) });
  if (band.kind === "holiday") return band.label;
  return w(band.kind === "closed" ? "cal.band_closed" : "cal.band_suspended", {
    label: band.label,
    courts: band.courts.join(", "),
  });
}

/** "24/03". */
export const shortDay = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
