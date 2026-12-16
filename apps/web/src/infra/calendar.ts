// The firm's Google calendar provider (docs/PLANO.md F6; parity TB-055): Google's, with the platform's client
// (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET); for a firm on its simulators (the user, 2026-12-16), the stand-in where it
// is offered (CALENDAR_FAKE=1, never in production), lenient so the app that connects and the worker that writes take
// each other's grants. Null where neither is set.
import { FakeCalendarProvider } from "@onejur/calendar/fake";
import { GoogleCalendarProvider } from "@onejur/calendar/providers/google";
import type { CalendarProvider } from "@onejur/calendar/types";
import { firmStandIn } from "./stand-in.ts";

const shared = globalThis as typeof globalThis & { __onejurFakeCalendar?: FakeCalendarProvider };
let google: GoogleCalendarProvider | null = null;

/** The calendar provider of a firm whose switch is `simulated`, or null where none is set. */
export function calendarProvider(simulated: boolean): CalendarProvider | null {
  if (firmStandIn("CALENDAR_FAKE", simulated)) {
    shared.__onejurFakeCalendar ??= new FakeCalendarProvider({ lenient: true });
    return shared.__onejurFakeCalendar;
  }
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  google ??= new GoogleCalendarProvider({ clientId, clientSecret });
  return google;
}
