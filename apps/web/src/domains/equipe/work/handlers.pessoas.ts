// The handlers of the team's part "pessoas" (docs/PLANO.md 4.5, F11).
import type { Handler } from "../../../infra/worker/types.ts";

export const handlers: Record<string, Handler> = {
  // The day of the exit came: the database ends the account's access (or waits for a day moved later) in the job's
  // own closing transaction.
  "work.end_access":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ v: string }[]>`select worker.end_access(${job.key}::uuid) as v`;
      if (row?.v === "ended") log("team_access_ended", {});
    },
};
