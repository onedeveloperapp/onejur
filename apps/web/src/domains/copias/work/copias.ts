// The handlers of the lane `copias`, for the copies' process alone (worker/copias.ts): as browser.ts does for the
// browser's process, the worker's registry keeps stand-ins that refuse (handlers.ts), and this map takes their place
// there. What they are given comes from copias.env (the `postgres` login for pg_dump, Storage's S3 key, the bucket's
// key, the two public keys and the drill's private key; never an AI key nor VAULT_KEYS).
import { metricsHandler } from "./metrics.ts";
import type { BackupStore, ObjectReader } from "@onejur/storage";
import type { Handler } from "../../../infra/worker/types.ts";
import { drillHandler, realCluster } from "./drill.ts";
import { dumpHandler } from "./dump.ts";
import { recipientsOf, type CopiasEnv } from "./env.ts";
import { erasureLogHandler } from "./erasures.ts";
import { filesHandler } from "./files.ts";
import { realPrograms } from "./programs.ts";

export type { CopiasEnv } from "./env.ts";

export function copiasHandlers(env: CopiasEnv): Record<string, Handler> {
  return {
    "ops.dump": dumpHandler(env),
    "ops.files_sync": filesHandler(env),
    "ops.restore_drill": drillHandler(env),
    "ops.erasure_log": erasureLogHandler(env),
    "ops.metrics_read": metricsHandler(env),
  };
}

/** The copies' environment from copias.env, with the stores the infra builds from the same file. */
export function copiasEnvFrom(
  vars: Readonly<Record<string, string | undefined>>,
  stores: { store: () => BackupStore; files: (bucket: string) => ObjectReader },
): CopiasEnv {
  const programs = realPrograms(vars.PG_BIN?.trim() || "/usr/lib/postgresql/17/bin");
  return {
    programs,
    store: stores.store,
    files: stores.files,
    recipients: recipientsOf(vars.BACKUP_PUBLIC_KEYS),
    identity: vars.BACKUP_DRILL_IDENTITY?.trim() || null,
    dumpUrl: vars.DUMP_DATABASE_URL?.trim() || null,
    workDir: vars.COPIAS_WORK_DIR?.trim() || "/trabalho",
    memoryDir: vars.COPIAS_MEMORY_DIR?.trim() || "/dev/shm/copias",
    cluster: realCluster(programs),
    metrics:
      vars.SUPABASE_URL?.trim() && vars.SUPABASE_SECRET_KEY?.trim()
        ? { url: vars.SUPABASE_URL.trim(), key: vars.SUPABASE_SECRET_KEY.trim() }
        : null,
  };
}
