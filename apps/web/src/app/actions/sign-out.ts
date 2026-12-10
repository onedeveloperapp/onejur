"use server";

// Signing out on this device (parity ID-012), from the header's menu and from the pages of the door. Back to sign in,
// or to the page that asked it (an invitation opened with another account). An operator in a support visit ends it
// first (parity OP-017), so the firm never reads as going on a visit whose session is gone; for anyone else the
// database refuses the end and nothing changes.
import { redirect } from "next/navigation";
import { safeNext, signOut } from "../../domains/identidade/index.ts";
import { endVisit } from "../../domains/operador/index.ts";

export async function signOutAction(form: FormData): Promise<void> {
  await endVisit();
  await signOut();
  redirect(safeNext(String(form.get("next") ?? ""), "/entrar"));
}
