"use server";

// The operator's acts in a firm's dossier (parity OP-010, OP-011, OP-014, OP-015, OP-017, OP-019, ID-056): each with the
// note the dialog asked for, refused by admin for anyone who is not an operator at aal2, and the dossier and the list read again.
import { revalidatePath } from "next/cache";
import {
  endCourtesy,
  giveCourtesy,
  openVisit,
  requestSupportAccess,
  resetFactors,
  setBlocked,
  setFirmModule,
  setFirmStandIns,
  setTestFirm,
  suspendSubscription,
} from "../../../../../domains/operador/index.ts";

function settled(firm: string, result: { ok: boolean; code?: string }): { code: string | null } {
  if (!result.ok) return { code: result.code ?? "failed" };
  revalidatePath(`/admin/escritorios/${firm}`);
  revalidatePath("/admin/escritorios");
  return { code: null };
}

export async function setModuleAction(
  firm: string,
  module: string,
  on: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await setFirmModule({ firm, module, on, note: note ?? "" }));
}

export async function setTestAction(
  firm: string,
  on: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await setTestFirm({ firm, on, note: note ?? "" }));
}

/** Turns the firm's simulators on or off (the user, 2026-12-16), with the note the dialog asked for. */
export async function setStandInsAction(
  firm: string,
  on: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await setFirmStandIns({ firm, on, note: note ?? "" }));
}

/** Asks the firm to let the support in (parity OP-019), with the reason the dialog asked for. */
export async function requestAccessAction(
  firm: string,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await requestSupportAccess({ firm, reason: note ?? "" }));
}

/** Removes a person's second factors and ends their sessions (parity OP-015), with the reason. */
export async function resetFactorsAction(
  firm: string,
  user: string,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await resetFactors({ user, reason: note ?? "" }));
}

/** Blocks or unblocks a person's account (parity OP-014), with the reason. */
export async function setBlockedAction(
  firm: string,
  user: string,
  blocked: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await setBlocked({ user, blocked, reason: note ?? "" }));
}

/** Opens a support visit to a person of the firm (parity OP-017), with the reason the dialog asked for. */
export async function openVisitAction(user: string, _value?: string, note?: string): Promise<{ code: string | null }> {
  const opened = await openVisit({ user, reason: note ?? "" });
  return opened.ok ? { code: null } : { code: opened.code };
}

/**
 * Gives the firm a courtesy (parity ID-056): the dialog's choice is the plan and how many days ("banca:30"; 0 for no
 * end), with the note.
 */
export async function giveCourtesyAction(
  firm: string,
  value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  const [plan, days] = (value ?? "").split(":");
  const count = Number(days);
  if (!plan || !Number.isInteger(count) || count < 0) return { code: "invalid" };
  const until = count > 0 ? new Date(Date.now() + count * 86_400_000).toISOString() : null;
  return settled(firm, await giveCourtesy({ firm, plan, until, note: note ?? "" }));
}

/** Ends the firm's courtesy (parity ID-056), with the note. */
export async function endCourtesyAction(
  firm: string,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await endCourtesy({ firm, note: note ?? "" }));
}

/** Suspends the firm's subscription, or takes the suspension back (parity OP-032), with the note. */
export async function suspendAction(
  firm: string,
  suspend: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await suspendSubscription({ firm, suspend, note: note ?? "" }));
}
