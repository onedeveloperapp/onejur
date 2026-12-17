"use server";

// The link to a new password (parity ID-006), and the new password itself.
import { redirect } from "next/navigation";
import { sendPasswordLink, setNewPassword } from "../../../domains/identidade/index.ts";

export interface SendLinkState {
  code: string | null;
  sent: boolean;
  /** The address the link went to, said back to the person (never whether it has an account). */
  email?: string;
}

export async function sendLinkAction(_previous: SendLinkState, form: FormData): Promise<SendLinkState> {
  const email = String(form.get("email") ?? "").trim();
  const { code } = await sendPasswordLink(email);
  return code ? { code, sent: false } : { code: null, sent: true, email };
}

export async function newPasswordAction(
  _previous: { code: string | null },
  form: FormData,
): Promise<{ code: string | null }> {
  const { code } = await setNewPassword(String(form.get("password") ?? ""));
  if (code === "factor_due") redirect("/entrar/fator?next=%2Fsenha%2Fnova");
  if (code) return { code };
  // From Perfil or the console's "Sua conta", back to it, where the new password is said saved; from the e-mail's
  // link, to the work.
  const from = form.get("de");
  redirect(from === "perfil" ? "/settings?senha=nova" : from === "conta" ? "/admin/conta?senha=nova" : "/inicio");
}
