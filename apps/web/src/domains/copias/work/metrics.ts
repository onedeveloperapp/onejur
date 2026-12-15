// The project's metrics, read by the copies' process every ten minutes (ops.metrics_read; docs/PLANO.md 4.5, "A
// batida"; parity OP-052): the Supabase's privileged metrics endpoint in Prometheus' text, with the project's secret
// key, which only copias.env holds. What it reads (the swap, the memory, the connections, the clients waiting for the
// pool) goes to worker.metrics_saved, which alerts past each line. Without the address or the key, it reads nothing.
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import type { CopiasEnv } from "./env.ts";

/** A failure another try may fix, under its code (the worker keeps the code, never the message). */
const again = (code: string) => Object.assign(new Error(code), { code });

export interface MetricsRead {
  swap_used_percent: number | null;
  memory_available_percent: number | null;
  connections: number | null;
  max_connections: number | null;
  pool_waiting: number | null;
}

/** Each sample of the text: its name and value, labels dropped; a name seen again sums. Pure. */
function samples(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of text.split(/\r?\n/u)) {
    if (!line || line.startsWith("#")) continue;
    const match = /^([A-Za-z_:][A-Za-z0-9_:]*)(?:\{[^}]*\})?\s+([-+0-9.eE]+|NaN)(?:\s+\d+)?$/u.exec(line.trim());
    if (!match) continue;
    const value = Number(match[2]);
    if (!Number.isFinite(value)) continue;
    out.set(match[1]!, (out.get(match[1]!) ?? 0) + value);
  }
  return out;
}

/** What the metrics say of the database's host and its pool; a reading they do not carry is null. Pure. */
export function readMetrics(text: string): MetricsRead {
  const s = samples(text);
  const get = (name: string) => s.get(name) ?? null;
  const swapTotal = get("node_memory_SwapTotal_bytes");
  const swapFree = get("node_memory_SwapFree_bytes");
  const memTotal = get("node_memory_MemTotal_bytes");
  const memAvailable = get("node_memory_MemAvailable_bytes");
  const waiting = [...s.entries()].filter(([name]) => /client_waiting|clients_waiting/u.test(name));
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    swap_used_percent:
      swapTotal !== null && swapFree !== null && swapTotal > 0
        ? round(((swapTotal - swapFree) * 100) / swapTotal)
        : null,
    memory_available_percent:
      memTotal !== null && memAvailable !== null && memTotal > 0 ? round((memAvailable * 100) / memTotal) : null,
    connections: get("pg_stat_database_num_backends") ?? get("pg_stat_activity_count"),
    max_connections: get("pg_settings_max_connections"),
    pool_waiting: waiting.length > 0 ? waiting.reduce((sum, [, value]) => sum + value, 0) : null,
  };
}

/** The privileged metrics' address of a project, from its API address. Pure. */
export function metricsUrl(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/u, "")}/customer/v1/privileged/metrics`;
}

export function metricsHandler(env: CopiasEnv): Handler {
  return async ({ signal, log }) => {
    const source = env.metrics;
    if (!source) {
      log("metrics_skipped", { reason: "not_set_up" });
      return;
    }
    const answer = await (env.fetch ?? fetch)(metricsUrl(source.url), {
      headers: { authorization: `Basic ${Buffer.from(`service_role:${source.key}`).toString("base64")}` },
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    }).catch(() => null);
    if (!answer) throw again("metrics_unreachable");
    if (answer.status === 401 || answer.status === 403) throw new PermanentError("metrics_refused");
    if (!answer.ok) throw again(`metrics_${answer.status}`);
    const read = readMetrics(await answer.text());
    return async (tx) => {
      const [row] = await tx<
        { found: Record<string, unknown> }[]
      >`select worker.metrics_saved(${tx.json(read)}) as found`;
      log("metrics", { ...read, alerts: row?.found ?? {} });
    };
  };
}
