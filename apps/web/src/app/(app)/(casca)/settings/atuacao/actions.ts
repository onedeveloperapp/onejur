"use server";

// The acts of "Atuação profissional" (parity ID-020): each calls the identity domain's command, which the database
// checks again, and reads the page again.
import { revalidatePath } from "next/cache";
import { addBarRegistration, removeBarRegistration } from "../../../../../domains/identidade/index.ts";
import { saveCertificate } from "../../../../../domains/tribunais/index.ts";

export interface AddState {
  code: string | null;
  done: boolean;
}

export async function addRegistrationAction(_previous: AddState, form: FormData): Promise<AddState> {
  const result = await addBarRegistration({
    uf: form.get("uf"),
    number: String(form.get("number") ?? ""),
    kind: form.get("kind"),
  });
  if (!result.ok) return { code: result.code, done: false };
  revalidatePath("/settings/atuacao");
  return { code: null, done: true };
}

export async function removeRegistrationAction(registration: string): Promise<{ code: string | null }> {
  const result = await removeBarRegistration({ registration });
  if (!result.ok) return { code: result.code };
  revalidatePath("/settings/atuacao");
  return { code: null };
}

export async function saveCertificateAction(input: {
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro";
  kind: "a1" | "a3_token" | "a3_card" | "cloud" | null;
  issuer: string;
  validUntil: string;
  checks: ("access" | "signer" | "validity" | "authenticator")[];
}): Promise<{ code: string | null }> {
  const result = await saveCertificate(input);
  if (!result.ok) return { code: result.code };
  revalidatePath("/settings/atuacao");
  return { code: null };
}
