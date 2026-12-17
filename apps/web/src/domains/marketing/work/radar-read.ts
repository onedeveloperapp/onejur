// The Radar's public counts read (parity MK-068): the job's key names the source, the bar's table ("oab") or the
// IBGE's estimate ("ibge"); what was read is kept whole by the database, which writes the states' numbers again and
// stores the next reading's instant, and a source not read now keeps its numbers and says why by a code.
import type { TransactionSql } from "postgres";
import { radarSources } from "../../../infra/radar.ts";
import type { Handler } from "../../../infra/worker/types.ts";

export const radarRead: Handler = async ({ job, log }) => {
  const sources = radarSources();
  if (job.key === "oab") {
    const answer = await sources.bar.lawyersByState();
    return async (tx: TransactionSql) => {
      if (answer.kind !== "read") {
        await tx`select worker.radar_source_unread('oab', ${answer.detail})`;
        log("radar_unread", { source: "oab", detail: answer.detail });
        return;
      }
      const [row] = await tx<{ n: number }[]>`
        select worker.radar_bar_saved(${tx.json(answer.counts as never)}::jsonb) as n`;
      log("radar_read", { source: "oab", states: row?.n ?? 0 });
    };
  }
  if (job.key === "ibge") {
    const answer = await sources.population.latestEstimate();
    return async (tx: TransactionSql) => {
      if (answer.kind !== "read") {
        await tx`select worker.radar_source_unread('ibge', ${answer.detail})`;
        log("radar_unread", { source: "ibge", detail: answer.detail });
        return;
      }
      const [row] = await tx<{ n: number }[]>`
        select worker.radar_population_saved(${answer.year}::int, ${tx.json(answer.towns as never)}::jsonb) as n`;
      log("radar_read", { source: "ibge", year: answer.year, towns: row?.n ?? 0 });
    };
  }
  log("radar_unknown_source", { source: job.key });
};
