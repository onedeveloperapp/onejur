// A message for later at its instant (parity AT-050): the database decides, under the rules of a message sent by hand
// at that moment, whether it goes to the outbox (msg.send) or waits for its author with why.
import type { Handler } from "../../../infra/worker/types.ts";

export const sendScheduled: Handler = async (ctx) => {
  return async (tx) => {
    const [row] = await tx<{ r: string }[]>`select worker.scheduled_send(${ctx.job.key}::uuid) as r`;
    ctx.log("send_scheduled", { result: row?.r ?? null });
  };
};
