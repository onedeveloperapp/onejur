// The commands of the platform's domain (docs/PLANO.md 4.3). A page's "use server" file calls these.
import { z } from "zod";
import { action } from "../../infra/action.ts";

/** The person looked at their bell: what came until now is no longer new. */
export const bellSeen = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.bell_seen()`;
  return null;
});

/** The person sets a notice of OneJur aside, for good and for themselves (parity OP-027). */
export const dismissAnnouncement = action(z.object({ announcement: z.uuid() }), async (input, { tx }) => {
  await tx`select api.dismiss_announcement(${input.announcement})`;
  return null;
});
