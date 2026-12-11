// The work of the firm's own subscription. The provider is called before the transaction that keeps what follows; a
// subscription made with the provider in memory (a rehearsal) has nothing at a real provider to end.
import { providerFor } from "../../../infra/billing.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";

async function endAtProvider(provider: string, id: string): Promise<void> {
  if (provider === "fake") return;
  const done = await providerFor(provider).cancel(id);
  if (done.ok) return;
  // A provider that refuses the call itself refuses it again: the job dies and the operator is alerted.
  if (done.code === "refused") throw new PermanentError(`provider_${done.detail ?? "refused"}`);
  throw new Error(`provider_${done.code}`);
}

export const handlers: Record<string, Handler> = {
  "billing.event": async ({ job }) => {
    return async (tx) => {
      const [row] = await tx<{ outcome: string }[]>`select worker.billing_event(${job.key}::bigint) as outcome`;
      // Its subscription's start is still on the way: another try, with the queue's backoff.
      if (row?.outcome === "retry") throw new Error("subscription_unknown");
    };
  },

  "billing.settle": async ({ job, sql }) => {
    const ends = await sql<{ provider: string; provider_subscription_id: string }[]>`
      select * from worker.billing_settle_ends(${job.key}::uuid)`;
    for (const end of ends) await endAtProvider(end.provider, end.provider_subscription_id);
    return async (tx) => {
      await tx`select worker.billing_settle(${job.key}::uuid)`;
    };
  },

  "billing.expire_checkout": async ({ job, sql }) => {
    const [row] = await sql<
      { due: { due: boolean; provider: string; provider_subscription_id: string | null } | null }[]
    >`
      select worker.billing_checkout_due(${job.key}::uuid) as due`;
    const due = row?.due;
    if (due?.due && due.provider_subscription_id) await endAtProvider(due.provider, due.provider_subscription_id);
    return async (tx) => {
      await tx`select worker.billing_checkout_expire(${job.key}::uuid)`;
    };
  },
};
