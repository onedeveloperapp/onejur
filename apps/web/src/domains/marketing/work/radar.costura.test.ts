// The Radar's public counts read by the worker against the embedded database (parity MK-068): a job per source, the
// bar's table and the IBGE's estimate read through their stand-ins and kept whole, each state's numbers written; a
// source that could not be read keeps the numbers and says why by a code. Run by npm run test:costura, which gives
// EMBEDDED_DB_URL.
import { FakeBarSource, FakePopulationSource } from "@onejur/radar/fake";
import { UF_OF_CODE, UFS } from "@onejur/radar/types";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { replaceRadarSources } from "../../../infra/radar.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const RADAR = kinds.filter((k) => k.kind === "ref.radar_read");
const codeOf = Object.fromEntries(Object.entries(UF_OF_CODE).map(([code, uf]) => [uf, code]));

const counts = UFS.map((uf, index) => ({
  uf,
  lawyers: 1000 * (index + 1),
  interns: 1,
  supplementary: 2,
  foreignConsultants: 3,
  total: 1000 * (index + 1) + 3,
}));
const towns = UFS.map((uf, index) => ({
  ibgeCode: Number(`${codeOf[uf]}00001`),
  uf,
  municipality: `Cidade Inventada ${uf}`,
  population: 100_000 * (index + 1),
}));

describe.skipIf(!url)("the Radar's public counts", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  // Each case waits for its own reading: what another worker left (a job, an outcome) is cleared first.
  beforeEach(async () => {
    await admin`delete from ops.jobs where kind = 'ref.radar_read'`;
    await admin`update ref.radar_sources set outcome = null`;
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceRadarSources(null);
    await admin`delete from ops.jobs where kind = 'ref.radar_read'`;
  });

  afterAll(async () => {
    // Back to the database as the migrations left it: no number, both sources due.
    await admin`delete from ref.radar_states where true`;
    await admin`delete from ref.radar_bar_counts where true`;
    await admin`delete from ref.radar_population where true`;
    await admin`update ref.radar_sources set next_at = now(), read_at = null, outcome = null`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 20_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function worker() {
    running.push(
      await startWorker({
        process: "t-radar",
        lanes: ["external"],
        kinds: RADAR.map((declared) => ({ ...declared, backoffSeconds: [1], handler: handlers[declared.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  const outcomes = () =>
    admin<{ source: string; outcome: string | null }[]>`select source, outcome from ref.radar_sources order by source`;

  it("reads each source by its job and keeps each state's lawyers and people", async () => {
    replaceRadarSources({ bar: new FakeBarSource(counts), population: new FakePopulationSource(2099, towns) });
    await worker();
    await admin`select private.enqueue('ref.radar_read', 'oab'), private.enqueue('ref.radar_read', 'ibge')`;
    const read = await until(outcomes, (rows) => rows.every((row) => row.outcome === "read"));
    expect(read.map((row) => row.outcome)).toEqual(["read", "read"]);
    const states = await admin<{ uf: string; lawyers: number; population: string; year: number }[]>`
      select uf, lawyers, population, year from ref.radar_states order by uf`;
    expect(states).toHaveLength(27);
    expect(states.find((state) => state.uf === "GO")).toMatchObject({
      lawyers: 1000 * (UFS.indexOf("GO") + 1),
      population: String(100_000 * (UFS.indexOf("GO") + 1)),
      year: 2099,
    });
    const [bar] = await admin<{ foreign_consultants: number }[]>`
      select foreign_consultants from ref.radar_bar_counts where uf = 'SP'`;
    expect(bar?.foreign_consultants).toBe(3);
  });

  it("keeps the numbers of a source it could not read, and says why", async () => {
    replaceRadarSources({
      bar: new FakeBarSource(counts, { down: true }),
      population: new FakePopulationSource(2099, towns, { down: true }),
    });
    await worker();
    await admin`select private.enqueue('ref.radar_read', 'oab'), private.enqueue('ref.radar_read', 'ibge')`;
    const read = await until(outcomes, (rows) => rows.every((row) => row.outcome === "down"));
    expect(read.map((row) => row.outcome)).toEqual(["down", "down"]);
    const [kept] = await admin<{ n: number }[]>`
      select count(*)::int as n from ref.radar_states where lawyers is not null and population is not null`;
    expect(kept?.n).toBe(27);
  });
});
