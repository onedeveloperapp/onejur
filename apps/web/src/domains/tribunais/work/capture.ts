// The reading of the DJEN for one registration at the bar (parity TB-023): the database says which days are still to
// read; each listing is whole or an error; days that hold more than one listing reads are asked again in fewer days,
// down to one; what each listing gave is kept at once, so a reading that stops halfway goes on from there. Only ids,
// counts and codes reach a log.
import type { DjenClient, DjenCommunication } from "@onejur/courts/types";
import type { TransactionSql } from "postgres";
import { djenClient, djenStopCode, tooManyDays } from "../../../infra/djen.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import type { Handler, JobContext } from "../../../infra/worker/types.ts";

interface CaptureTarget {
  uf: string;
  number: string;
  since: string;
  until: string;
  window_days: number;
}

/** A listing a turn starts no later than this, so the last one and its keeping fit in the reservation. */
const TURN_MS = 120_000;

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The next days to ask, from `from` through at most `span` days and never past `through`; null once nothing is left. */
export function nextWindow(from: string, through: string, span: number): { since: string; until: string } | null {
  if (from > through) return null;
  const until = addDays(from, Math.max(span, 1) - 1);
  return { since: from, until: until > through ? through : until };
}

export async function readRegistration(
  ctx: JobContext,
  client: DjenClient,
  registration: string,
  org: string,
  now: () => number = Date.now,
): Promise<string> {
  const [row] = await ctx.sql<{ t: CaptureTarget | null }[]>`
    select worker.djen_capture_target(${registration}::uuid, ${org}::uuid) as t`;
  const target = row?.t;
  if (!target) return "gone";
  const stopAt = now() + TURN_MS;
  let from = String(target.since).slice(0, 10);
  const through = String(target.until).slice(0, 10);
  let span = Math.max(Number(target.window_days) || 1, 1);
  for (;;) {
    const window = nextWindow(from, through, span);
    if (!window) return "done";
    if (now() > stopAt) return "paused";
    let listed: DjenCommunication[];
    try {
      listed = await client.listByOab({
        uf: target.uf,
        number: target.number,
        since: window.since,
        until: window.until,
      });
    } catch (thrown) {
      if (tooManyDays(thrown)) {
        // One day that holds more than a listing reads is beyond what the API gives: the reading stops before it.
        if (window.since === window.until) return "djen_too_many";
        span = Math.max(Math.floor(span / 2), 1);
        continue;
      }
      return djenStopCode(thrown);
    }
    const [saved] = await ctx.sql<{ s: { kept: number; new: number; skipped: number; gone?: boolean } }[]>`
      select worker.djen_capture_save(${registration}::uuid, ${org}::uuid, ${ctx.sql.json(listed as never)}::jsonb,
        ${window.until}::date) as s`;
    if (saved?.s.gone) return "gone";
    ctx.log("djen_window", { registration, days: window.since === window.until ? 1 : span, ...saved?.s });
    from = addDays(window.until, 1);
  }
}

export const captureHandler: Handler = async (ctx) => {
  const [registration, org] = ctx.job.key.split(":");
  if (!registration || !org) return;
  const client = djenClient(ctx.sql, await firmSimulated(ctx.sql, org));
  const outcome = client ? await readRegistration(ctx, client, registration, org) : "djen_off";
  return async (tx: TransactionSql) => {
    if (outcome === "gone") return;
    const [ended] = await tx<{ s: string }[]>`
      select worker.djen_capture_end(${registration}::uuid, ${org}::uuid, ${outcome}) as s`;
    ctx.log("djen_capture", { registration, outcome, ended: ended?.s });
  };
};
