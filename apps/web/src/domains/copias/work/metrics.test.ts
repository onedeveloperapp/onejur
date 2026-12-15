import { describe, expect, it } from "vitest";
import { metricsUrl, readMetrics } from "./metrics.ts";

describe("the project's metrics", () => {
  it("read the swap, the memory, the connections and the clients waiting, labels summed", () => {
    const text = [
      "# TYPE node_memory_SwapTotal_bytes gauge",
      "node_memory_SwapTotal_bytes 1000",
      "node_memory_SwapFree_bytes 400",
      "node_memory_MemTotal_bytes 2000",
      "node_memory_MemAvailable_bytes 150",
      'pg_stat_database_num_backends{datname="postgres"} 30',
      'pg_stat_database_num_backends{datname="outro"} 5',
      "pg_settings_max_connections 60",
      'pgbouncer_pools_client_waiting_connections{database="postgres"} 3',
      'pgbouncer_pools_client_waiting_connections{database="outro"} 1',
    ].join("\n");
    expect(readMetrics(text)).toEqual({
      swap_used_percent: 60,
      memory_available_percent: 7.5,
      connections: 35,
      max_connections: 60,
      pool_waiting: 4,
    });
  });

  it("leave out what the text does not carry, never a zero in its place", () => {
    expect(readMetrics("node_memory_MemTotal_bytes 2000\nnada 1")).toEqual({
      swap_used_percent: null,
      memory_available_percent: null,
      connections: null,
      max_connections: null,
      pool_waiting: null,
    });
  });

  it("are read at the project's privileged address", () => {
    expect(metricsUrl("https://abc.supabase.co/")).toBe("https://abc.supabase.co/customer/v1/privileged/metrics");
  });
});
