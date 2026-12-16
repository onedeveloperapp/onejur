// A hearing written on the firm's Google calendar (parity TB-055): the grant opened from the vault for this one use,
// the event of the hearing's own id written (or taken out when cancelled), naming the act and the case's number, never
// a person of the case, sending no e-mail and inviting nobody. A grant taken back or a calendar deleted stops the
// calendar, said to who manages the firm; a passing failure is tried again.
import {
  CalendarAuthError,
  CalendarGoneError,
  CalendarPlatformError,
  CalendarUnavailableError,
  type CalendarEvent,
} from "@onejur/calendar/types";
import { eventIdOf } from "@onejur/calendar/event-id";
import type { TransactionSql } from "postgres";
import { calendarProvider } from "../../../infra/calendar.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import { workerVault } from "../../../infra/vault.ts";
import { DeferError, type Handler } from "../../../infra/worker/types.ts";

interface SyncTarget {
  org_id: string;
  connection: string;
  calendar: string;
  remove: boolean;
  kind: "conciliacao" | "instrucao" | "una" | "outra";
  mode: "presencial" | "videoconferencia" | "hibrida";
  case_id: string;
  case_number: number | null;
  court: string | null;
  cnj: string | null;
  start: string;
  zone: string;
  place: string | null;
  link: string | null;
}

const KIND: Record<SyncTarget["kind"], string> = {
  conciliacao: "Audiência de conciliação",
  instrucao: "Audiência de instrução e julgamento",
  una: "Audiência una",
  outra: "Audiência",
};

const cnjOf = (cnj: string) =>
  `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;

/** The event of a hearing: its act and the case's number, its place or link; never a person of the case. */
export function eventOf(hearing: string, t: SyncTarget, origin: string | null, minutes = 60): CalendarEvent {
  const start = new Date(t.start);
  return {
    id: eventIdOf(hearing),
    summary: [KIND[t.kind], t.case_number ? `Caso ${t.case_number}` : null].filter(Boolean).join(" · "),
    description: [t.court, t.cnj ? cnjOf(t.cnj) : null].filter(Boolean).join(" · "),
    location: t.mode === "presencial" ? t.place : (t.link ?? t.place),
    start: start.toISOString(),
    end: new Date(start.getTime() + minutes * 60_000).toISOString(),
    timeZone: t.zone,
    sourceUrl: origin ? `${origin}/casos/${t.case_id}` : null,
  };
}

export const calendarHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: SyncTarget | null }[]>`select worker.calendar_sync_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const done = (outcome: string, failure: string | null) => async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`select worker.calendar_synced(${id}::uuid, ${outcome}, ${failure}) as s`;
    log("calendar_synced", { hearing: id, outcome: saved?.s, failure });
  };
  const provider = calendarProvider(await firmSimulated(sql, t.org_id));
  if (!provider) return done("failed", "calendar_unavailable");
  const vault = workerVault(sql);
  if (!vault) return done("failed", "vault_unavailable");
  const opened = await vault.open({ orgId: t.org_id, connectionId: t.connection }, "calendar.hearing");
  if (opened.kind !== "opened") return done("lost", opened.code);
  const grant = { refreshToken: opened.payload.refresh_token ?? "" };
  try {
    if (t.remove) {
      const gone = await provider.deleteEvent(grant, t.calendar, eventIdOf(id));
      return done(gone, null);
    }
    const written = await provider.upsertEvent(
      grant,
      t.calendar,
      eventOf(id, t, process.env.APP_ORIGIN?.trim() || null),
    );
    return done(written, null);
  } catch (error) {
    if (error instanceof CalendarAuthError) return done("lost", "calendar_grant");
    if (error instanceof CalendarGoneError) return done("lost", "calendar_gone");
    if (error instanceof CalendarPlatformError)
      throw new DeferError("calendar_platform", new Date(Date.now() + 15 * 60_000));
    if (error instanceof CalendarUnavailableError) throw error;
    throw error;
  }
};
