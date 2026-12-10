"use server";

// The acts of "Acesso do suporte" (parity OP-018, OP-019): letting OneJur's support in for some hours, ending it and
// answering its request "not now", each through the identity domain's command, which the database checks again (who
// manages the firm or decides for it).
import { revalidatePath } from "next/cache";
import {
  declineSupportRequest,
  endSupportAccess,
  grantSupportAccess,
} from "../../../../../domains/identidade/index.ts";

export interface SupportState {
  code: string | null;
  done: boolean;
}

export async function grantSupportAction(_previous: SupportState, form: FormData): Promise<SupportState> {
  const note = form.get("note");
  const granted = await grantSupportAccess({ hours: form.get("hours"), note: typeof note === "string" ? note : "" });
  if (!granted.ok) return { code: granted.code === "invalid" ? "hours_invalid" : granted.code, done: false };
  revalidatePath("/settings/suporte");
  return { code: null, done: true };
}

/** Answers the support's request "not now" (parity OP-019). */
export async function declineSupportAction(): Promise<{ code: string | null }> {
  const declined = await declineSupportRequest({});
  if (!declined.ok) return { code: declined.code };
  revalidatePath("/settings/suporte");
  return { code: null };
}

export async function endSupportAction(): Promise<{ code: string | null }> {
  const ended = await endSupportAccess({});
  if (!ended.ok) return { code: ended.code };
  revalidatePath("/settings/suporte");
  return { code: null };
}
