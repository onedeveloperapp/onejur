"use server";

// The acts of "Conexões" (parity ID-045, ID-059, ID-060): ending an account of the firm at a vendor, or a lawyer's
// custody, through the identity domain's commands, which the database checks again (an account: who manages the firm
// account, at aal2; a custody: its lawyer, a sócio or who manages).
import { revalidatePath } from "next/cache";
import {
  connectSignatureAccount,
  connectSignatureSimulator,
  disconnectConnection,
  endCustody,
} from "../../../../../domains/identidade/index.ts";
import { giveMniCredential } from "../../../../../domains/tribunais/index.ts";
import {
  acceptWebRisk,
  beginWebLink,
  cancelWebLink,
  connectWhatsappSimulator,
  disconnectWhatsapp,
} from "../../../../../domains/atendimento/index.ts";

export async function disconnectAction(connection: string): Promise<{ code: string | null }> {
  const ended = await disconnectConnection({ connection });
  if (!ended.ok) return { code: ended.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

export async function endCustodyAction(connection: string): Promise<{ code: string | null }> {
  const ended = await endCustody({ connection });
  if (!ended.ok) return { code: ended.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

/** Connects the signature platform's stand-in as the firm's signature account, where it stands (parity CA-050). */
export async function connectSimulatorAction(): Promise<{ code: string | null }> {
  const done = await connectSignatureSimulator();
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

/** Connects the simulator as the firm's WhatsApp, where it stands (parity AT-006). */
export async function connectWhatsappSimulatorAction(): Promise<{ code: string | null }> {
  const done = await connectWhatsappSimulator();
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

/** Disconnects the firm's WhatsApp (parity AT-009). */
export async function disconnectWhatsappAction(number: string): Promise<{ code: string | null }> {
  const done = await disconnectWhatsapp({ number });
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

/** Accepts the risk of WhatsApp Web for the process notices out of the 24 hours, or takes it back (D34, D55). */
export async function acceptWebRiskAction(accept: boolean): Promise<{ code: string | null }> {
  const done = await acceptWebRisk({ accept });
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

/** Links the firm's number by the QR of WhatsApp Web, the risk read and accepted in the dialog (the user, 2026-12-15). */
export async function beginWebLinkAction(): Promise<{ code: string | null }> {
  const done = await beginWebLink({ accept: true });
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

/** Stops the linking by QR still open. */
export async function cancelWebLinkAction(link: string): Promise<{ code: string | null }> {
  const done = await cancelWebLink({ link });
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

export interface MniState {
  code: string | null;
  saved: boolean;
}

const field = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Who manages the firm gives the credential the court granted for its channel (D53): the id and password, or the
 * firm's e-CNPJ A1 file with its password, read here and sealed at once (domains/tribunais, giveMniCredential).
 */
export async function giveMniAction(court: string, _previous: MniState, form: FormData): Promise<MniState> {
  const kind = field(form, "kind");
  let given: Record<string, unknown>;
  if (kind === "certificate") {
    const file = form.get("pfx");
    if (!(file instanceof File) || file.size === 0) return { code: "mni_fields", saved: false };
    if (file.size > 12_000) return { code: "certificate_too_large", saved: false };
    given = { court, kind, pfx: new Uint8Array(await file.arrayBuffer()), senha: field(form, "senha") };
  } else {
    given = { court, kind: "password", manifestante: field(form, "manifestante"), senha: field(form, "senha") };
  }
  const done = await giveMniCredential(given);
  if (!done.ok) return { code: done.code, saved: false };
  revalidatePath("/settings/conexoes");
  return { code: null, saved: true };
}

export interface SignatureState {
  code: string | null;
  saved: boolean;
  /** The safes of a D4Sign account with more than one, for the person to choose. */
  safes: { uuid: string; name: string }[] | null;
}

/**
 * Who manages the firm connects its signature account at ZapSign or D4Sign (parity CA-050): the token checked at the
 * platform and sealed at once (domains/identidade, connectSignatureAccount). Its page and the setup's step follow.
 */
export async function connectSignatureAction(_previous: SignatureState, form: FormData): Promise<SignatureState> {
  const done = await connectSignatureAccount({
    method: field(form, "method"),
    sandbox: field(form, "sandbox") === "1",
    token: field(form, "token"),
    cryptKey: field(form, "cryptKey") || null,
    safe: field(form, "safe") || null,
  });
  if (!done.ok) {
    return { code: done.code, saved: false, safes: "safes" in done ? done.safes : null };
  }
  revalidatePath("/settings/conexoes");
  revalidatePath("/configurar");
  return { code: null, saved: true, safes: null };
}
