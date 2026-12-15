"use server";

// The acts of "Conexões" (parity ID-045, ID-059, ID-060): ending an account of the firm at a vendor, or a lawyer's
// custody, through the identity domain's commands, which the database checks again (an account: who manages the firm
// account, at aal2; a custody: its lawyer, a sócio or who manages).
import { revalidatePath } from "next/cache";
import {
  connectSignatureSimulator,
  disconnectConnection,
  endCustody,
} from "../../../../../domains/identidade/index.ts";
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
