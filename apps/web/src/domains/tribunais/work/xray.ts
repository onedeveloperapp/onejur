// The X-ray of an OAB registration (parity TB-035): what the DJEN published of it in the days asked, in numbers only
// (communications, lawsuits, by court, kind, month and class), read once and never kept beyond its counts; for a firm's
// setup, also the areas its lawsuits tell (areas-v1), to propose them.
import { kindOfCommunication } from "@onejur/courts/djen-systems";
import type { DjenCommunication } from "@onejur/courts/types";
import { type LawsuitSign, proposeAreas } from "@onejur/rules/areas";
import type { TransactionSql } from "postgres";
import { djenClient, djenStopCode, platformDjenClient, tooManyDays } from "../../../infra/djen.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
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

const INSS = /\bINSS\b|INSTITUTO NACIONAL D[OE] SEGURO SOCIAL/u;

/**
 * What the area of each lawsuit is read from (areas-v1): its court, its class, its kind and whether its texts name the
 * INSS. An airline is never read here: the passenger module's area shows only for a firm that has it (the owner,
 * 2026-12-05), so its lawsuits read as the consumers' a small-claims court carries.
 */
export function areaSignsOf(items: readonly DjenCommunication[]): LawsuitSign[] {
  const lawsuits = new Map<string, { court: string; className: string | null; unit: string | null; inss: boolean }>();
  for (const item of items) {
    if (!/^\d{20}$/u.test(item.cnj)) continue;
    const lawsuit = lawsuits.get(item.cnj) ?? { court: item.court, className: null, unit: null, inss: false };
    lawsuit.className ??= item.className;
    lawsuit.unit ??= item.unit;
    lawsuit.inss ||= INSS.test(item.text.toUpperCase());
    lawsuits.set(item.cnj, lawsuit);
  }
  return [...lawsuits.values()].map((lawsuit) => ({
    court: lawsuit.court,
    className: lawsuit.className,
    kind: kindOfCommunication({ className: lawsuit.className, unit: lawsuit.unit }),
    airline: false,
    inss: lawsuit.inss,
  }));
}

const addDays = (day: string, n: number) => {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + n);
  return at.toISOString().slice(0, 10);
};

export const xrayHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<
    { t: { uf: string; number: string; since: string; until: string; firm: boolean; org_id: string | null } | null }[]
  >`select worker.xray_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  // A firm's X-ray reads where the firm stands (the user, 2026-12-16); the operator's, of no firm, as the platform's.
  const client = t.org_id ? djenClient(sql, await firmSimulated(sql, t.org_id)) : platformDjenClient(sql);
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
  const areas = !failure && t.firm ? proposeAreas(areaSignsOf(items)).areas : null;
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.xray_saved(${id}::uuid, ${counts ? tx.json(counts as never) : null}::jsonb, ${failure},
                               ${areas ? tx.json(areas as never) : null}::jsonb) as s`;
    log("djen_xray", { outcome: saved?.s, communications: items.length, failure });
  };
};
