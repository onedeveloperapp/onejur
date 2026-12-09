import type { Handler } from "../../../infra/worker/types.ts";

export const handlers: Record<string, Handler> = {
  "ops.health_probe": async ({ sql }) => {
    await sql`select 1`;
  },
};
