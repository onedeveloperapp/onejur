"use server";

// The operator invites an address to found a firm, or revokes the invitation (D5).
import { revalidatePath } from "next/cache";
import { inviteFounder, revokeFounding } from "../../../../domains/operador/index.ts";

export interface InviteState {
  code: string | null;
  link: string | null;
}

export async function inviteFounderAction(
  origin: string,
  _previous: InviteState,
  form: FormData,
): Promise<InviteState> {
  const result = await inviteFounder({ email: form.get("email"), firm: form.get("firm") });
  if (!result.ok) return { code: result.code, link: null };
  revalidatePath("/admin/convites");
  return { code: null, link: result.data.token ? `${origin}/convite/${result.data.token}` : null };
}

export async function revokeFoundingAction(form: FormData): Promise<void> {
  await revokeFounding({ invitation: form.get("invitation") });
  revalidatePath("/admin/convites");
}
