// The firm's Google calendar provider (docs/PLANO.md F6; parity TB-055): Google's in production, with the platform's
// client (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET); outside production, the stand-in (CALENDAR_FAKE=1), lenient so
// the app that connects and the worker that writes take each other's grants. Null where neither is set.
import { FakeCalendarProvider } from "@onejur/calendar/fake";
import { GoogleCalendarProvider } from "@onejur/calendar/providers/google";
import type { CalendarProvider } from "@onejur/calendar/types";
import { isProduction, standIn } from "./stand-in.ts";

const shared = globalThis as typeof globalThis & { __onejurFakeCalendar?: FakeCalendarProvider };
let google: GoogleCalendarProvider | null = null;

export function calendarProvider(): CalendarProvider | null {
  if (!isProduction() && standIn("CALENDAR_FAKE")) {
    shared.__onejurFakeCalendar ??= new FakeCalendarProvider({ lenient: true });
    return shared.__onejurFakeCalendar;
  }
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  google ??= new GoogleCalendarProvider({ clientId, clientSecret });
  return google;
}
