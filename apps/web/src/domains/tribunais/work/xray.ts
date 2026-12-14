// The X-ray of an OAB registration (parity TB-035): what the DJEN published of it in the days asked, in numbers only
// (communications, lawsuits, by court, kind, month and class), read once and never kept beyond its counts.
import type { DjenCommunication } from "@onejur/courts/types";
import type { TransactionSql } from "postgres";
import { djenClient, djenStopCode, tooManyDays } from "../../../infra/djen.ts";
import type { Handler } from "../../../infra/worker/types.ts";

const tally = (keys: string[]) =>
  Object.fromEntries(
    [...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]),
  );

/** The counts of what the DJEN published: never a text, a party nor a number. */
export function xrayCounts(items: readonly DjenCommunication[]) {
  const lawsuits = new Map<string, DjenCommunication>();
  for (const item of items) if (/^\d{20}$/u.test(item.cnj)) lawsuits.set(item.cnj, item);
  const classes = tally([...lawsuits.values()].map((c) => c.className ?? "sem classe"));
  return {
    communications: items.length,
    lawsuits: lawsuits.size,
    byCourt: tally([...lawsuits.values()].map((c) => c.court)),
    byKind: tally(items.map((c) => c.kind)),
    byMonth: tally(items.map((c) => c.availableOn.slice(0, 7))),
    byClass: Object.fromEntries(Object.entries(classes).slice(0, 10)),
  };
}

const addDays = (day: string, n: number) => {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + n);
  return at.toISOString().slice(0, 10);
};

export const xrayHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: { uf: string; number: string; since: string; until: string } | null }[]>`
    select worker.xray_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const client = djenClient(sql);
  const items: DjenCommunication[] = [];
  let failure: string | null = client ? null : "djen_off";
  let from = t.since;
  let span = 7;
  while (client && !failure && from <= t.until) {
    const until = addDays(from, span - 1) > t.until ? t.until : addDays(from, span - 1);
    try {
      items.push(...(await client.listByOab({ uf: t.uf, number: t.number, since: from, until })));
      from = addDays(until, 1);
    } catch (thrown) {
      if (tooManyDays(thrown) && span > 1) {
        span = Math.max(1, Math.floor(span / 2));
        continue;
      }
      failure = djenStopCode(thrown);
    }
  }
  const counts = failure ? null : xrayCounts(items);
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.xray_saved(${id}::uuid, ${counts ? tx.json(counts as never) : null}::jsonb, ${failure}) as s`;
    log("djen_xray", { outcome: saved?.s, communications: items.length, failure });
  };
};
