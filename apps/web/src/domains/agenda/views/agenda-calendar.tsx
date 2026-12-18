"use client";

// The Agenda in calendars (parity TR-040 to TR-042, TR-046; the canvas the owner approved on 2026-12-04, "concordo com a
// Hoje e a Agenda"). Who works the firm's lawsuits comes to see what each day holds and whose it is: the deadlines with
// their internal day beside the fatal one, the hearings and the sessions with who answers for them, the meetings with
// a lawyer, the publications on the day the DJEN made them available, and the days with no deadline of the courts of
// the firm's lawsuits. Each calendar and each person is switched on and off at the side; the address keeps the way,
// the day and what is off (replaceState, so the history is not filled). A day opens whole at the side, each item with
// its lawsuit and the way to its case; a deadline and a hearing are written for a case through "Adicionar". On a phone
// the bar and the days come first and the side after them, with no month in small (the month is the page itself).
//
// A month's grid of days (six weeks) is read at once: the week, the day and the month in small move within it without
// asking again. The page reads the month on screen with the rest (`initial`), so the calendar arrives drawn; the
// browser asks only for another month (GET /api/agenda/dias), or again when the page was read again behind it.
import { CaretDownIcon, CaretLeftIcon, CaretRightIcon, PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import { EmptyState } from "../../../ui/empty-state.tsx";
import { addDays, type AgendaItems, type CalendarMode, rangeOf, readAgendaItems, stepOf, weekDays } from "./agenda.ts";
import { AddPanel, type AddActions, type AddKind } from "./agenda-add.tsx";
import { DayPanel } from "./agenda-day.tsx";
import { DayCards, MonthGrid, WeekGrid } from "./agenda-grids.tsx";
import {
  AGENDA_CALENDARS,
  agendaBands,
  type AgendaCalendar,
  agendaPlaceAddress,
  type AgendaPlace,
  bandsOn,
  calendarItems,
  itemsByDay,
  meetingAreaName,
  visibleItems,
} from "./calendars.ts";
import { CALENDAR_LOOK, type IslandWords, wordOf } from "./look.ts";

export interface AgendaPerson {
  id: string;
  name: string;
}

export interface AgendaAct {
  slug: string;
  name: string;
  days: number;
}

/** The days the page read with the rest, as the database answered them. */
export interface AgendaFirstRead {
  from: string;
  to: string;
  raw: unknown;
}

type Read = { kind: "loading" } | { kind: "ready"; from: string; items: AgendaItems } | { kind: "error" };

const MODES: readonly CalendarMode[] = ["mes", "semana", "dia"];

const monthOf = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
const dayAndMonth = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
export const longDay = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
const narrowWeekday = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** The hour in Brasília, said once the browser runs and every minute after. */
function useNowTime(): string | null {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tell = () =>
      setNow(
        new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
          timeZone: "America/Sao_Paulo",
        }).format(new Date()),
      );
    tell();
    const timer = window.setInterval(tell, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** A person's initials: the first letter of their first and of their last name. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.charAt(0) ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.charAt(0) ?? "") : "";
  return `${first}${last}`.toUpperCase() || "?";
}

function Toggle({ on, mark, label, onFlip }: { on: boolean; mark: ReactNode; label: string; onFlip: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onFlip}
      className={cn(
        "border-grey-100 focus-visible:outline-primary inline-flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-full border px-3 text-left text-sm focus-visible:outline-2",
        "lg:w-full lg:rounded-md lg:border-0 lg:px-1.5",
        on ? "text-text-primary" : "text-text-muted bg-grey-25 lg:bg-transparent",
      )}
    >
      {mark}
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

export function AgendaCalendar({
  place: initialPlace,
  today,
  meId,
  people,
  writes,
  acts,
  words,
  actions,
  initial,
  contentOn = false,
}: {
  place: AgendaPlace & { mode: CalendarMode };
  today: string;
  meId: string;
  people: readonly AgendaPerson[];
  /** Who signs or looks after deadlines: "Adicionar" offers a deadline and a hearing of a case. */
  writes: boolean;
  acts: readonly AgendaAct[];
  words: IslandWords;
  actions: AddActions;
  initial: AgendaFirstRead | null;
  /** Whether the firm has its Conteúdo on: its calendar is drawn only then (a calendar with no source never is). */
  contentOn?: boolean;
}) {
  const w = wordOf(words);
  const [place, setPlace] = useState(initialPlace);
  const day = place.day ?? today;
  const month = day.slice(0, 7);
  const range = useMemo(() => rangeOf("mes", `${month}-01`), [month]);
  const firstReady = initial && initial.from === range.from ? initial : null;
  const [read, setRead] = useState<Read>(() =>
    firstReady ? { kind: "ready", from: firstReady.from, items: readAgendaItems(firstReady.raw) } : { kind: "loading" },
  );
  const handed = useRef(firstReady ? firstReady.from : null);
  const [adopted, setAdopted] = useState(initial);
  const asked = useRef(0);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [adding, setAdding] = useState<AddKind | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const nowTime = useNowTime();

  // The address keeps the way, the day and what is off, with no step of the history for each switch.
  useEffect(() => {
    const next = agendaPlaceAddress(place, today);
    if (`${window.location.pathname}${window.location.search}` !== next) window.history.replaceState(null, "", next);
  }, [place, today]);

  const load = useCallback(async () => {
    const ticket = ++asked.current;
    setRead((current) => (current.kind === "ready" && current.from === range.from ? current : { kind: "loading" }));
    try {
      const response = await fetch(`/api/agenda/dias?de=${range.from}&ate=${range.to}`, { cache: "no-store" });
      if (ticket !== asked.current) return;
      if (!response.ok) return setRead({ kind: "error" });
      const raw = (await response.json()) as unknown;
      if (ticket !== asked.current) return;
      setRead({ kind: "ready", from: range.from, items: readAgendaItems(raw) });
    } catch {
      if (ticket === asked.current) setRead({ kind: "error" });
    }
  }, [range.from, range.to]);

  useEffect(() => {
    if (handed.current === range.from) return;
    handed.current = null;
    void load();
  }, [load, range.from]);

  // The page read again behind the calendar (a mark moved): its month, when it is the one on screen, is drawn
  // (React's "adjusting state when a prop changes").
  if (initial !== adopted) {
    setAdopted(initial);
    if (initial && initial.from === range.from) {
      setRead({ kind: "ready", from: initial.from, items: readAgendaItems(initial.raw) });
    }
  }

  const ready = read.kind === "ready" && read.from === range.from ? read : null;
  const all = useMemo(
    () => (ready ? calendarItems(ready.items, range.from, range.to, today) : []),
    [ready, range.from, range.to, today],
  );
  const area = place.area ?? null;
  const shown = useMemo(
    () => visibleItems(all, new Set(place.calendarsOff), new Set(place.peopleOff), area),
    [all, place.calendarsOff, place.peopleOff, area],
  );
  const areaName = useMemo(() => meetingAreaName(all, area), [all, area]);
  const byDay = useMemo(() => itemsByDay(shown), [shown]);
  const bands = useMemo(
    () => (ready && !place.calendarsOff.includes("recesso") ? agendaBands(ready.items, range.from, range.to) : []),
    [ready, place.calendarsOff, range.from, range.to],
  );

  const view = rangeOf(place.mode, day);
  const inView = shown.filter((item) => item.day >= view.from && item.day <= view.to).length;
  const somethingOff = place.calendarsOff.length > 0 || place.peopleOff.length > 0 || area !== null;
  const title =
    place.mode === "dia"
      ? longDay(day)
      : place.mode === "semana"
        ? w("cal.week_range", { from: dayAndMonth(view.from), to: dayAndMonth(view.to) })
        : monthOf(day);

  const go = (next: Partial<AgendaPlace>) => setPlace((current) => ({ ...current, ...next }) as typeof current);
  const flip = <T extends string>(list: readonly T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  // Six weeks of the month in small, a last week wholly of the next month left out.
  const full = rangeOf("mes", `${month}-01`);
  const mini: string[] = [];
  for (let cell = full.from; cell <= full.to; cell = addDays(cell, 1)) mini.push(cell);
  const grid = mini[35]?.slice(0, 7) === month ? mini : mini.slice(0, 35);
  const counts = new Map([...byDay].map(([key, list]) => [key, list.length]));

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => go({ day: today })}>
        {w("cal.today")}
      </Button>
      <span className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          aria-label={w("cal.previous")}
          onClick={() => go({ day: stepOf(place.mode, day, -1) })}
        >
          <CaretLeftIcon size={16} aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-label={w("cal.next")}
          onClick={() => go({ day: stepOf(place.mode, day, 1) })}
        >
          <CaretRightIcon size={16} aria-hidden />
        </Button>
      </span>
      <h2
        id="agenda-calendar-title"
        aria-live="polite"
        className="text-text-primary min-w-0 flex-1 text-lg font-bold first-letter:uppercase"
      >
        {title}
      </h2>
      <div
        role="group"
        aria-label={w("cal.modes")}
        className="border-grey-100 flex w-full rounded-md border p-0.5 sm:w-auto"
      >
        {MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={place.mode === mode}
            onClick={() => go({ mode })}
            className={cn(
              "h-8 flex-1 cursor-pointer rounded px-3 text-sm font-semibold sm:flex-none",
              place.mode === mode ? "bg-primary-tint text-text-primary" : "text-text-secondary-dark hover:bg-grey-25",
            )}
          >
            {w(`cal.mode_${mode}`)}
          </button>
        ))}
        <Link
          href="/agenda"
          className="text-text-secondary-dark hover:bg-grey-25 inline-flex h-8 flex-1 items-center justify-center rounded px-3 text-sm font-semibold no-underline sm:flex-none"
        >
          {w("cal.mode_lista")}
        </Link>
      </div>
    </div>
  );

  let body: ReactNode;
  if (read.kind === "error") {
    body = (
      <section className="border-grey-100 bg-background-paper flex flex-col gap-2.5 rounded-xl border p-5">
        <p role="status" className="text-text-secondary-dark text-sm">
          {w("cal.failed")}
        </p>
        <Button variant="outline" size="sm" className="self-start" onClick={() => void load()}>
          {w("cal.retry")}
        </Button>
      </section>
    );
  } else if (!ready) {
    body = (
      <div aria-busy="true" className="bg-grey-50 h-[520px] animate-pulse rounded-xl">
        <span className="sr-only">{w("cal.loading")}</span>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        {place.mode === "mes" ? (
          <>
            <div className="hidden md:block">
              <MonthGrid day={day} today={today} byDay={byDay} bands={bands} w={w} onOpen={setOpenDay} />
            </div>
            <div className="md:hidden">
              <DayCards
                days={grid.filter((cell) => cell.slice(0, 7) === month)}
                today={today}
                byDay={byDay}
                bands={bands}
                w={w}
                onOpen={setOpenDay}
              />
            </div>
          </>
        ) : (
          <>
            <div className={place.mode === "semana" ? "hidden md:block" : ""}>
              <WeekGrid
                days={place.mode === "semana" ? weekDays(day) : [day]}
                today={today}
                nowTime={nowTime}
                byDay={byDay}
                bands={bands}
                w={w}
                onOpen={setOpenDay}
                onDay={(next) => go({ mode: "dia", day: next })}
              />
            </div>
            {place.mode === "semana" ? (
              <div className="md:hidden">
                <DayCards days={weekDays(day)} today={today} byDay={byDay} bands={bands} w={w} onOpen={setOpenDay} />
              </div>
            ) : null}
          </>
        )}
        {inView === 0 ? (
          <EmptyState
            illustration="prazos"
            layout="row"
            title={w("cal.empty_title")}
            line={w(somethingOff ? "cal.empty_line_off" : "cal.empty_line")}
            action={
              somethingOff ? (
                <Button variant="outline" size="sm" onClick={() => go({ calendarsOff: [], peopleOff: [], area: null })}>
                  {w("cal.empty_all_on")}
                </Button>
              ) : undefined
            }
          />
        ) : null}
      </div>
    );
  }

  return (
    <section
      aria-labelledby="agenda-calendar-title"
      className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start"
    >
      <aside
        aria-label={w("cal.side")}
        className="border-grey-100 bg-background-paper order-2 flex flex-col gap-5 rounded-xl border p-4 lg:order-1 lg:row-span-2"
      >
        {writes ? (
          <div className="relative">
            <Button
              className="w-full"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <PlusIcon size={16} aria-hidden />
              {w("cal.add")}
              <CaretDownIcon size={14} aria-hidden />
            </Button>
            {menuOpen ? (
              <div
                role="menu"
                className="border-grey-100 bg-background-paper absolute right-0 left-0 z-30 mt-1 flex flex-col rounded-lg border p-1.5 shadow-lg"
              >
                {(["deadline", "hearing"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    role="menuitem"
                    className="text-text-primary hover:bg-grey-25 cursor-pointer rounded-md px-3 py-2 text-left text-sm"
                    onClick={() => {
                      setMenuOpen(false);
                      setAdding(kind);
                    }}
                  >
                    {w(kind === "deadline" ? "cal.add_deadline" : "cal.add_hearing")}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <section aria-labelledby="agenda-calendars" className="flex flex-col gap-1">
          <h2 id="agenda-calendars" className="text-text-muted mb-1 text-xs font-bold tracking-wider uppercase">
            {w("cal.calendars")}
          </h2>
          <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-0">
            {AGENDA_CALENDARS.filter((calendar) => calendar !== "conteudo" || contentOn).map(
              (calendar: AgendaCalendar) => {
                const on = !place.calendarsOff.includes(calendar);
                const look = CALENDAR_LOOK[calendar];
                return (
                  <Toggle
                    key={calendar}
                    on={on}
                    label={w(`cal.calendar.${calendar}`)}
                    onFlip={() => go({ calendarsOff: flip(place.calendarsOff, calendar) })}
                    mark={
                      <span
                        aria-hidden
                        className={cn(
                          "size-4 shrink-0 rounded-[5px] border-2",
                          look.mark,
                          on ? look.dot : "bg-transparent",
                        )}
                      />
                    }
                  />
                );
              },
            )}
          </div>
        </section>

        {people.length > 0 ? (
          <section aria-labelledby="agenda-people" className="flex flex-col gap-1">
            <h2 id="agenda-people" className="text-text-muted mb-1 text-xs font-bold tracking-wider uppercase">
              {w("cal.people")}
            </h2>
            <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-0">
              {people.map((person) => {
                const on = !place.peopleOff.includes(person.id);
                const name = person.name || w("cal.no_name");
                return (
                  <Toggle
                    key={person.id}
                    on={on}
                    label={person.id === meId ? w("cal.me", { name }) : name}
                    onFlip={() => go({ peopleOff: flip(place.peopleOff, person.id) })}
                    mark={
                      <span
                        aria-hidden
                        className={cn(
                          "border-primary flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold",
                          on ? "bg-primary text-text-contrast" : "text-primary bg-transparent",
                        )}
                      >
                        {initialsOf(person.name)}
                      </span>
                    }
                  />
                );
              })}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="agenda-mini" className="hidden flex-col gap-1 lg:flex">
          <h2 id="agenda-mini" className="text-text-muted mb-1 text-xs font-bold tracking-wider first-letter:uppercase">
            {monthOf(day)}
          </h2>
          <div className="grid max-w-xs grid-cols-7 gap-0.5 text-center text-xs lg:max-w-none">
            {grid.slice(0, 7).map((weekday) => (
              <span key={weekday} aria-hidden className="text-text-muted py-0.5 font-semibold uppercase">
                {narrowWeekday(weekday)}
              </span>
            ))}
            {grid.map((cell) => {
              const count = counts.get(cell) ?? 0;
              const other = cell.slice(0, 7) !== month;
              const isToday = cell === today;
              return (
                <button
                  key={cell}
                  type="button"
                  onClick={() => {
                    go({ day: cell });
                    if (place.mode === "mes") setOpenDay(cell);
                  }}
                  aria-label={w(count === 1 ? "cal.day_label_one" : "cal.day_label_many", {
                    day: longDay(cell),
                    count,
                  })}
                  aria-current={isToday ? "date" : undefined}
                  className={cn(
                    "focus-visible:outline-primary relative cursor-pointer rounded-md py-1 focus-visible:outline-2",
                    isToday ? "bg-primary text-text-contrast font-bold" : "hover:bg-grey-25",
                    !isToday && other && "text-text-disabled",
                    !isToday && cell === day && "ring-primary ring-1",
                  )}
                >
                  {Number.parseInt(cell.slice(8, 10), 10)}
                  {count > 0 && !other ? (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute bottom-0 left-1/2 size-1 -translate-x-1/2 rounded-full",
                        // Something on the day, of any calendar: a neutral mark, never a calendar's hue.
                        isToday ? "bg-text-contrast" : "bg-text-muted",
                      )}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      </aside>

      <div className="order-1 flex min-w-0 flex-col gap-3 lg:order-2">
        {toolbar}
        {area ? (
          // The Funil's "Reuniões do mês" opened the Agenda on its area's meetings (D37): the cut said, one click away.
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-text-secondary-dark text-sm">{w("cal.area_active")}</span>
            <button
              type="button"
              aria-label={w("cal.area_remove", {
                label: areaName ? w("cal.area_only", { area: areaName }) : w("cal.area_only_some"),
              })}
              onClick={() => go({ area: null })}
              className="bg-grey-50 text-text-primary hover:bg-grey-100 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full pr-2.5 pl-3 text-xs font-semibold"
            >
              {areaName ? w("cal.area_only", { area: areaName }) : w("cal.area_only_some")}
              <XIcon size={12} aria-hidden />
            </button>
          </div>
        ) : null}
        {said ? (
          <p role="status" className="bg-success-tint text-text-primary rounded-md px-3.5 py-2.5 text-sm">
            {said}
          </p>
        ) : null}
        {body}
      </div>

      {openDay ? (
        <DayPanel
          day={openDay}
          title={longDay(openDay)}
          items={byDay.get(openDay) ?? []}
          bands={bandsOn(bands, openDay)}
          people={people}
          w={w}
          onClose={() => setOpenDay(null)}
        />
      ) : null}
      {adding ? (
        <AddPanel
          kind={adding}
          startOn={day < today ? today : day}
          today={today}
          acts={acts}
          w={w}
          actions={actions}
          onClose={(done) => {
            setAdding(null);
            if (done) {
              setSaid(done);
              void load();
            }
          }}
        />
      ) : null}
    </section>
  );
}
