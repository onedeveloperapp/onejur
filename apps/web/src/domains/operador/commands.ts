// The operator's acts (docs/PLANO.md 4.2): each in the operator's transaction, refused by admin for anyone else.
import { z } from "zod";
import { operatorAction } from "../../infra/action.ts";

/** Invites an address to found a firm (D5); the link comes back at once, to copy. */
export const inviteFounder = operatorAction(
  z.object({ email: z.email().max(254), firm: z.string().trim().min(2).max(120) }),
  async (input, { tx }) => {
    const [row] = await tx<{ invitation_id: string; token: string }[]>`
      select * from admin.invite_founder(${input.email}, ${input.firm})`;
    return { invitation: row?.invitation_id ?? null, token: row?.token ?? null };
  },
);

/** Revokes an open invitation to found a firm. */
export const revokeFounding = operatorAction(z.object({ invitation: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.revoke_founding(${input.invitation})`;
  return null;
});
