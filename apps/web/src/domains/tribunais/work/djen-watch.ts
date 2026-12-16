// The DJEN watched and read by a lawsuit's number (parity TB-015, TB-030, TB-086): one look an hour at a state court's
// day, kept with what it saw; a lawsuit's history, on the lawyer's request; and a filing whose answer was lost, whose
// number is the one act of the DJEN that names its court, its claimants, its opponent and its day
// (@onejur/rules/protocolo, numero-no-djen-v1). The public API for a firm on the real vendors, the stand-in for one on
// its simulators (the user, 2026-12-16); the platform's look, the API in production and the stand-in outside it.
import { lostFilingNumber, type DjenSeen } from "@onejur/rules/protocolo";
import type { TransactionSql } from "postgres";
import { djenClient, djenStopCode, platformDjenClient } from "../../../infra/djen.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import type { Handler } from "../../../infra/worker/types.ts";

export const probeHandler: Handler = async ({ sql, log }) => {
  const [row] = await sql<{ t: { court: string; day: string } | null }[]>`select worker.djen_probe_target() as t`;
  const t = row?.t;
  const client = platformDjenClient(sql);
  if (!t || !client) return;
  const started = Date.now();
  let seen: Awaited<ReturnType<typeof client.probe>> | null = null;
  let failure: string | null = null;
  try {
    seen = await client.probe({ court: t.court, day: t.day });
  } catch (thrown) {
    failure = djenStopCode(thrown);
  }
  const ms = Date.now() - started;
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.djen_probe_saved(${t.court}, ${t.day}::date, ${seen !== null}, ${ms}, ${seen?.items ?? null},
        ${seen?.withoutText ?? null}, ${tx.json((seen?.systems ?? {}) as never)}::jsonb, ${failure}) as s`;
    log("djen_probe", { court: t.court, ms, outcome: saved?.s, failure });
  };
};

export const historyHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: { org_id: string; cnj: string; since: string } | null }[]>`
    select worker.djen_history_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const client = djenClient(sql, await firmSimulated(sql, t.org_id));
  let items: unknown[] = [];
  let failure: string | null = client ? null : "djen_off";
  if (client) {
    try {
      items = (await client.listByProcess({ cnj: t.cnj })).filter((c) => c.availableOn >= t.since);
    } catch (thrown) {
      failure = djenStopCode(thrown);
    }
  }
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ n: number }[]>`
      select worker.djen_history_saved(${id}::uuid, ${tx.json(items as never)}::jsonb, ${failure}) as n`;
    log("djen_history", { lawsuit: id, listed: items.length, new: saved?.n ?? 0, failure });
  };
};

interface LostTarget {
  org_id: string;
  court: string;
  sent_on: string;
  claimants: string[];
  opponent: string | null;
  known: string[];
  registrations: { uf: string; number: string }[];
}

export const lookupHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: LostTarget | null }[]>`select worker.lookup_djen_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const client = djenClient(sql, await firmSimulated(sql, t.org_id));
  if (!client) return;
  const seen: DjenSeen[] = [];
  for (const registration of t.registrations) {
    try {
      const listed = await client.listByOab({ ...registration, since: t.sent_on });
      seen.push(...listed.map((c) => ({ court: c.court, cnj: c.cnj, availableOn: c.availableOn, parties: c.parties })));
    } catch (thrown) {
      log("djen_lookup_failed", { submission: id, code: djenStopCode(thrown) });
    }
  }
  const number = lostFilingNumber(
    { court: t.court, sentOn: t.sent_on, claimants: t.claimants, opponent: t.opponent, known: t.known },
    seen,
  );
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`select worker.lookup_djen_saved(${id}::uuid, ${number}) as s`;
    log("djen_lookup", { submission: id, seen: seen.length, outcome: saved?.s });
  };
};
