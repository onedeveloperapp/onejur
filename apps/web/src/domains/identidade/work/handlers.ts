import type { Handler } from "../../../infra/worker/types.ts";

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
};
