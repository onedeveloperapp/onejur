// The commands of the platform's domain (docs/PLANO.md 4.3). A page's "use server" file calls these.
import { z } from "zod";
import { action } from "../../infra/action.ts";

/** The person looked at their bell: what came until now is no longer new. */
export const bellSeen = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.bell_seen()`;
  return null;
});
