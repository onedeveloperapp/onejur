import { workerVault } from "../../../infra/vault.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";

export const handlers: Record<string, Handler> = {
  "core.support_request":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.support_request_send(${job.key})`;
    },

  "core.support_access_lapse":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.support_access_lapse(${job.key})`;
    },

  "ops.support_visit_lapse":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.support_visit_lapse(${job.key})`;
    },

  "core.connection_expire":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.connection_expire(${job.key})`;
    },

  // The nightly check of the setups: every firm's steps and lines of what waits, brought up to their facts.
  "core.setup_reconcile":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ firms: number }[]>`select worker.setup_reconcile() as firms`;
      if (row) log("setup_reconciled", { firms: row.firms });
    },

  "custody.code_expire":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.batch_code_expire(${job.key})`;
    },

  // Each batch commits on its own (worker.vault_rewrap), so a stop halfway keeps what was resealed; the job ends when a
  // batch finds nothing left to do, or its lease runs short and the reconciler brings the rest back.
  "custody.rekey": async ({ sql, signal, log }) => {
    const vault = workerVault(sql);
    if (!vault) throw new PermanentError("vault_keys_missing");
    let rewrapped = 0;
    let discarded = 0;
    for (let batch = 0; batch < 50 && !signal.aborted; batch += 1) {
      const report = await vault.rewrap(100);
      rewrapped += report.rewrapped;
      discarded += report.discarded.length;
      if (report.rewrapped + report.discarded.length === 0) break;
    }
    log("vault_rewrapped", { rewrapped, discarded, key_version: vault.currentKeyVersion });
  },
};
