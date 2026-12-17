"use server";

// The acts of the team's page (parity ID-016, ID-017, ID-019): each calls the identity domain's command, which the
// database refuses unless the person may, and reads the page again. Leaving is the person's own, in Perfil.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  invite,
  removeMember,
  revokeInvitation,
  setMemberFunction,
  setMemberRole,
  setSigner,
  transferOwnership,
} from "../../../../domains/identidade/index.ts";
import { removeHearingContact, saveHearingContact } from "../../../../domains/tribunais/index.ts";
import { requestOrigin } from "../../../../infra/session.ts";
import {
  TEAM_SEARCH_COOKIE,
  TEAM_SEARCH_MARK,
  TEAM_SEARCH_MAX,
  TEAM_SEARCH_PATH,
  TEAM_SEARCH_SECONDS,
  TEAM_VIEWS,
} from "./search.ts";

/** The Time's search, posted: kept in a short cookie of /equipe, the address with only its view and the mark. */
export async function searchTeamAction(form: FormData): Promise<void> {
  const store = await cookies();
  const raw = form.get("busca");
  const query = (typeof raw === "string" ? raw : "").trim().slice(0, TEAM_SEARCH_MAX);
  const next = new URLSearchParams();
  const view = form.get("ver");
  if (typeof view === "string" && (TEAM_VIEWS as readonly string[]).includes(view)) next.set("ver", view);
  if (query) {
    store.set(TEAM_SEARCH_COOKIE, query, {
      path: TEAM_SEARCH_PATH,
      maxAge: TEAM_SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", TEAM_SEARCH_MARK);
  } else {
    store.delete({ name: TEAM_SEARCH_COOKIE, path: TEAM_SEARCH_PATH });
  }
  const address = next.toString();
  redirect(address ? `${TEAM_SEARCH_PATH}?${address}` : TEAM_SEARCH_PATH);
}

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

/** Who signs what OneJur prepares for the firm: a partner or who manages the firm account chooses (parity ID-030). */
export async function setSignerAction(person: string, signs: boolean): Promise<ActState> {
  const result = await setSigner({ person, signs });
  if (!result.ok) return { code: result.code };
  revalidatePath("/", "layout");
  return { code: null };
}

/** Who goes to a hearing with no account, corrected or taken off the firm's list (TB-111). */
export async function saveContactAction(input: {
  contact: string;
  name: string;
  phone: string;
}): Promise<{ code: string | null }> {
  const result = await saveHearingContact(input);
  if (!result.ok) return { code: result.code };
  revalidatePath("/equipe");
  return { code: null };
}

export async function removeContactAction(contact: string): Promise<{ code: string | null }> {
  const result = await removeHearingContact({ contact });
  if (!result.ok) return { code: result.code };
  revalidatePath("/equipe");
  return { code: null };
}
