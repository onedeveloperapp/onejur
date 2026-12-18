// The one door of the Agenda (docs/PLANO.md 5.1, F7; parity TR-040 to TR-046): another domain, a page or a route imports
// only this.
export { endCalendarLink, setMorningEmail, startCalendarLink, stopMorningEmail } from "./commands.ts";
export {
  HEARING_VIEWS,
  readAgenda,
  readAgendaDays,
  readCalendarFeed,
  readLawsuitChoices,
  readStopLink,
  type AgendaAsk,
  type AgendaMe,
  type HearingList,
  type HearingListRow,
  type HearingView,
  type LawsuitChoice,
  type OwingRow,
} from "./queries.ts";
export {
  addDays as agendaAddDays,
  type CalendarMode,
  rangeOf as agendaRangeOf,
  readAgendaItems,
  todayInBrasilia,
} from "./views/agenda.ts";
export {
  meetingsOfAreaAddress,
  modeOf as agendaModeOf,
  readCalendarsOff,
  readDay as readAgendaDay,
  readMeetingArea,
  readPeopleOff,
} from "./views/calendars.ts";
export { agendaEvents, writeIcs } from "./views/ics.ts";
export {
  dayWords as agendaDayWords,
  has as agendaHas,
  islandWords as agendaIslandWords,
  morningPreview,
  refusal as agendaRefusal,
  say as agendaSay,
  t as agendaWords,
  type AgendaKey,
} from "./views/words.ts";
export { AgendaCalendar, type AgendaFirstRead } from "./views/agenda-calendar.tsx";
export { type AddOutcome, type DeadlineAsk, type HearingAsk } from "./views/agenda-add.tsx";
export { MorningPanel, type LinkOutcome } from "./views/agenda-morning.tsx";
export { OwingActs, OwingOutcomeProvider } from "./views/hearing-owing.tsx";
