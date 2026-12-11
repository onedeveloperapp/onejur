// Times as a person in Brazil reads them: the clock and the day in São Paulo's time, the same on the server and in the
// browser, so a time rendered by one is the time the other hydrates.
import { LOCALE } from "@onejur/content";
const CLOCK = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const SHORT = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
const SHOWN = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/**
 * The moment of a server render. A server component renders once per request, so the time it renders at is a value
 * of the request, as a cookie is: the screen says "Conferido às" from it.
 */
export function renderedNow(): number {
  return Date.now();
}

/** "10:42". */
export function clock(at: Date | string | number): string {
  return CLOCK.format(new Date(at));
}

/** "2026-12-10", the calendar day in São Paulo. */
export function dayOf(at: Date | string | number): string {
  return DAY.format(new Date(at));
}

/** "10/12/2026", the day as a person reads it; `dayOf` is the day as a key. */
export function shownDay(at: Date | string | number): string {
  return SHOWN.format(new Date(at));
}

/** "10/12". */
export function shortDay(at: Date | string | number): string {
  return SHORT.format(new Date(at));
}

/** How many calendar days from today to the day of `at` in São Paulo (0 today, 1 tomorrow, -1 yesterday). */
export function daysFromToday(at: Date | string | number, now: Date = new Date()): number {
  const day = (d: Date | string | number) => Date.parse(`${dayOf(d)}T00:00:00Z`);
  return Math.round((day(at) - day(now)) / 86_400_000);
}
