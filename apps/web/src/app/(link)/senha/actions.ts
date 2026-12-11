"use server";

// The link to a new password (parity ID-006), and the new password itself.
import { redirect } from "next/navigation";
import { sendPasswordLink, setNewPassword } from "../../../domains/identidade/index.ts";

export async function sendLinkAction(_previous: { code: string | null; sent: boolean }, form: FormData) {
  const { code } = await sendPasswordLink(String(form.get("email") ?? ""));
  return { code, sent: !code };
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
