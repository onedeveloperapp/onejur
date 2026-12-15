// The worker process on the VPS (docs/PLANO.md 4.5): the lanes send, core, ai-*, external, maintenance and render (the
// letterhead's copy, which asks the office suite beside it at OFFICE_URL). Bundled by worker/build.mjs; its environment
// comes from worker.env, which only this service reads.
import os from "node:os";
import postgres from "postgres";
import { announceAiKeys } from "../src/infra/ai.ts";
import { POOLED } from "../src/infra/pooler.ts";
import { announceVaultKey } from "../src/infra/vault.ts";
import { openWaPlatform } from "../src/infra/whatsapp.ts";
import { startOpenWaIngress } from "../src/infra/worker/openwa-ingress.ts";
import { registry } from "../src/infra/worker/registry.ts";
import { startWorker } from "../src/infra/worker/runtime.ts";

const LANES = ["send", "core", "ai-interactive", "ai-background", "ai-batch", "external", "maintenance", "render"];

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const log = (event: string, data?: Record<string, unknown>) =>
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...data }));

const work = postgres(required("DATABASE_URL"), {
  ...POOLED,
  max: Number(process.env.WORKER_POOL ?? 5),
  // A pooler that stopped answering is given up, and the loop asks again (runtime.ts): it never waits for good.
  query_timeout: 120,
  ssl: process.env.DATABASE_SSL === "off" ? false : "require",
  idle_timeout: 20,
  max_lifetime: 30 * 60,
  connect_timeout: 15,
  onnotice: () => {},
});
const session = postgres(required("DATABASE_SESSION_URL"), {
  max: 3,
  prepare: false,
  ssl: process.env.DATABASE_SSL === "off" ? false : "require",
  connect_timeout: 15,
  onnotice: () => {},
});

const worker = await startWorker({
  process: "worker",
  lanes: LANES,
  kinds: registry(),
  work,
  session,
  foldMarks: true,
  host: os.hostname(),
  commit: process.env.COMMIT ?? "local",
  log,
}).catch((error: unknown) => {
  log("start_failed", { name: (error as Error)?.name ?? "error" });
  process.exit(1);
});
log("started", { lanes: LANES, kinds: registry().length, commit: process.env.COMMIT ?? "local" });

// The newest key of VAULT_KEYS this worker holds: tokens under an older one are sealed again (custody.rekey).
await announceVaultKey(work)
  .then((enqueued) => log("vault_key", { rekey: enqueued }))
  .catch((error: unknown) => log("vault_key_failed", { name: (error as Error)?.name ?? "error" }));

// Which providers' keys this worker holds, in production (never the keys): the console refuses a version without one.
await announceAiKeys(work)
  .then((reported) => log("ai_keys", { reported }))
  .catch((error: unknown) => log("ai_keys_failed", { name: (error as Error)?.name ?? "error" }));

// The door where the platform's OpenWA delivers what its sessions receive (the user, 2026-12-15), where OpenWA is set.
const openWa = openWaPlatform();
const ingress = openWa
  ? startOpenWaIngress({ sql: work, url: openWa.webhookUrl, secret: openWa.webhookSecret, log })
  : null;

let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    ingress?.close();
    void worker
      .stop()
      .then(() => Promise.all([work.end({ timeout: 5 }), session.end({ timeout: 5 })]))
      .then(() => process.exit(0));
  });
}
