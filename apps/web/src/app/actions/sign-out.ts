"use server";

// Signing out on this device (parity ID-012), from the header's menu and from the pages of the door. Back to sign in,
// or to the page that asked it (an invitation opened with another account).
import { redirect } from "next/navigation";
import { safeNext, signOut } from "../../domains/identidade/index.ts";

export async function signOutAction(form: FormData): Promise<void> {
  await signOut();
  redirect(safeNext(String(form.get("next") ?? ""), "/entrar"));
}
