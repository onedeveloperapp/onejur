"use server";

// The acts of the team's page (parity ID-016, ID-017, ID-019): each calls the identity domain's command, which the
// database refuses unless the person may, and reads the page again. Leaving takes the person to /comecar.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  invite,
  leaveFirm,
  removeMember,
  revokeInvitation,
  setMemberFunction,
  setMemberRole,
  transferOwnership,
} from "../../../../domains/identidade/index.ts";
import { requestOrigin } from "../../../../infra/session.ts";

export interface InviteState {
  code: string | null;
  /** The link of the invitation just made, to copy, and its address. */
  link: string | null;
  email: string | null;
}

export async function inviteAction(_previous: InviteState, form: FormData): Promise<InviteState> {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const result = await invite({ email, role: form.get("role") ?? "member", function: form.get("function") });
  if (!result.ok) return { code: result.code, link: null, email: null };
  revalidatePath("/equipe");
  const link = result.data.token ? `${await requestOrigin()}/convite/${result.data.token}` : null;
  return { code: null, link, email };
}

export interface ActState {
  code: string | null;
}

async function settle(result: { ok: true } | { ok: false; code: string }): Promise<ActState> {
  if (!result.ok) return { code: result.code };
  revalidatePath("/equipe");
  return { code: null };
}

export async function revokeAction(invitation: string): Promise<ActState> {
  return settle(await revokeInvitation({ invitation }));
}

export async function setFunctionAction(person: string, fn = ""): Promise<ActState> {
  return settle(await setMemberFunction({ person, function: fn }));
}

export async function setRoleAction(person: string, role: string): Promise<ActState> {
  return settle(await setMemberRole({ person, role }));
}

export async function removeAction(person: string): Promise<ActState> {
  return settle(await removeMember({ person }));
}

export async function transferAction(person: string): Promise<ActState> {
  return settle(await transferOwnership({ person }));
}

export async function leaveAction(): Promise<ActState> {
  const result = await leaveFirm({});
  if (!result.ok) return { code: result.code };
  redirect("/comecar");
}
