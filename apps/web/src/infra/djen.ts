// The DJEN for the worker (docs/PLANO.md F6, pronto 4; parity TB-023): the public API, read from the one place the
// worker runs, one registration at a time, for every firm in production and, outside it, for a firm whose simulators
// the operator keeps off (the user, 2026-12-16), so a real firm is read where it is published. A firm on its
// simulators reads the stand-in (DJEN_SIMULATOR=1), which answers what the test court and the walks wrote in
// lawsuits.djen_stand_in, or nothing at all: an invented firm holds invented registrations, and one may be a real
// lawyer's number, so it never reaches the API. The platform's own look (the watch) reads as before: the API in
// production, the stand-in or nothing elsewhere.
import {
  DjenHttpClient,
  DjenInvalidQueryError,
  DjenRateLimitedError,
  DjenUnavailableError,
  DjenWindowTooLargeError,
} from "@onejur/courts/providers/djen";
import type { DjenClient, DjenCommunication, DjenProbe } from "@onejur/courts/types";
import type { Sql } from "postgres";
import { isProduction, onStandIns, standIn } from "./stand-in.ts";

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

/** The stand-in of the DJEN, over the database: what was written for a registration, within the days asked. */
export class StandInDjen implements DjenClient {
  private readonly sql: Sql;
  constructor(sql: Sql) {
    this.sql = sql;
  }

  async listByOab(input: { uf: string; number: string; since: string; until?: string }): Promise<DjenCommunication[]> {
    const until = input.until ?? input.since;
    if (!DAY.test(input.since) || !DAY.test(until)) throw new DjenInvalidQueryError("days");
    const [row] = await this.sql<{ items: DjenCommunication[] }[]>`
      select worker.djen_stand_in(${input.uf}, ${input.number}, ${input.since}::date, ${until}::date) as items`;
    return row?.items ?? [];
  }

  async listByProcess(input: { cnj: string }): Promise<DjenCommunication[]> {
    const [row] = await this.sql<{ items: DjenCommunication[] }[]>`
      select worker.djen_stand_in_process(${input.cnj}) as items`;
    return row?.items ?? [];
  }

  certificateUrl(hash: string): string {
    return `https://comunicaapi.pje.jus.br/api/v1/comunicacao/${encodeURIComponent(hash)}/certidao`;
  }

  async probe(): Promise<DjenProbe> {
    // The stand-in answers every look, with nothing seen: the watch of development never says the DJEN is down.
    return { items: 0, withoutText: 0, systems: {} };
  }
}

let real: DjenClient | null = null;

/**
 * The client a firm's reading goes through, or null where it is off: the API for a firm on the real vendors, the
 * stand-in for a firm on its simulators (`simulated`, its switch as firmSimulated reads it), off where the
 * environment offers none.
 */
export function djenClient(sql: Sql, simulated: boolean): DjenClient | null {
  if (!onStandIns(simulated)) {
    real ??= new DjenHttpClient();
    return real;
  }
  return standIn("DJEN_SIMULATOR") ? new StandInDjen(sql) : null;
}

/** The client of the platform's own look, of no firm: the API in production, elsewhere the stand-in or nothing. */
export function platformDjenClient(sql: Sql): DjenClient | null {
  return djenClient(sql, !isProduction());
}

/** Whether a listing asked more days than one listing reads: fewer days are asked again. */
export function tooManyDays(thrown: unknown): boolean {
  return thrown instanceof DjenWindowTooLargeError;
}

/** Why a reading stopped, as the code the database keeps. */
export function djenStopCode(thrown: unknown): string {
  if (thrown instanceof DjenRateLimitedError) return "djen_limited";
  if (thrown instanceof DjenUnavailableError) return "djen_unavailable";
  if (thrown instanceof DjenInvalidQueryError) return "djen_refused";
  return "capture_failed";
}
