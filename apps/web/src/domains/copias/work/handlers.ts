// The copies' kinds in the worker's registry (docs/PLANO.md 4.5): the lane `copias` is taken only by the copies'
// process, which runs its own handlers (copias.ts, with pg_dump, age and the bucket's key): the worker never takes one,
// and would refuse it if it did.
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";

const copiasOnly: Handler = async () => {
  throw new PermanentError("copias_lane_only");
};

export const handlers: Record<string, Handler> = {
  "ops.dump": copiasOnly,
  "ops.files_sync": copiasOnly,
  "ops.restore_drill": copiasOnly,
  "ops.erasure_log": copiasOnly,
  "ops.metrics_read": copiasOnly,
};
