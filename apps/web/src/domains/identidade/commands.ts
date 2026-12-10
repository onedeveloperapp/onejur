// The commands of the identity domain (docs/PLANO.md 4.3): founding a firm and joining one, for a person in no firm
// (they allow no_firm, and the database answers already_in_firm to anyone else); inviting and revoking, for who
// manages the firm. A page's "use server" file calls these.
import { z } from "zod";
import { action } from "../../infra/action.ts";

const FUNCTIONS = ["socio", "advogado", "controladoria", "atendimento"] as const;

/** Founds the firm of an invitation of the operator; the person becomes its titular. */
export const foundFirm = action(
  z.object({
    invitation: z.uuid(),
    name: z.string().trim().min(2).max(120),
    function: z.enum(FUNCTIONS),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.found_firm(${input.invitation}, ${input.name}, ${input.function}::core.firm_function) as id`;
    return { firm: row?.id ?? null };
  },
  // The database refuses a person already in a firm (already_in_firm), with its own words.
  { allow: ["no_firm", "ok"] },
);

/** Joins the firm of an invitation, with its role and function. */
export const acceptInvitation = action(
  z.object({ invitation: z.uuid() }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select api.accept_invitation(${input.invitation}) as id`;
    return { firm: row?.id ?? null };
  },
  // The database refuses a person already in a firm (already_in_firm), with its own words.
  { allow: ["no_firm", "ok"] },
);

/** Invites an address to the firm; the link comes back at once, to copy. */
export const invite = action(
  z.object({
    email: z.email().max(254),
    role: z.enum(["admin", "member"]),
    function: z.enum(FUNCTIONS),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ invitation_id: string; token: string }[]>`
      select * from api.invite(${input.email}, ${input.role}::core.firm_role, ${input.function}::core.firm_function)`;
    return { invitation: row?.invitation_id ?? null, token: row?.token ?? null };
  },
);

/** Revokes an open invitation of the firm. */
export const revokeInvitation = action(z.object({ invitation: z.uuid() }), async (input, { tx }) => {
  await tx`select api.revoke_invitation(${input.invitation})`;
  return null;
});

/** Changes what a person does in the firm. */
export const setMemberFunction = action(
  z.object({ person: z.uuid(), function: z.enum(FUNCTIONS) }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.set_member_function(${input.person}, ${input.function}::core.firm_function) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Makes a member an admin, or an admin a member: the titular only. */
export const setMemberRole = action(
  z.object({ person: z.uuid(), role: z.enum(["admin", "member"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.set_member_role(${input.person}, ${input.role}::core.firm_role) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Takes a person out of the firm. */
export const removeMember = action(z.object({ person: z.uuid() }), async (input, { tx }) => {
  await tx`select api.remove_member(${input.person})`;
  return null;
});

/** The person leaves the firm. */
export const leaveFirm = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.leave_firm()`;
  return null;
});

/** Hands the firm to another of its people; the titular stays as an admin. */
export const transferOwnership = action(z.object({ person: z.uuid() }), async (input, { tx }) => {
  await tx`select api.transfer_ownership(${input.person})`;
  return null;
});
