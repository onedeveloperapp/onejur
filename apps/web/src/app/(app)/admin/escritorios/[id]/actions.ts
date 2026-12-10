"use server";

// The operator's acts in a firm's dossier (parity OP-010, OP-011, OP-017, OP-019): each with the note the dialog
// asked for, refused by admin for anyone who is not an operator at aal2, and the dossier and the list read again.
import { revalidatePath } from "next/cache";
import { openVisit, requestSupportAccess, setFirmModule, setTestFirm } from "../../../../../domains/operador/index.ts";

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

/** Asks the firm to let the support in (parity OP-019), with the reason the dialog asked for. */
export async function requestAccessAction(
  firm: string,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(firm, await requestSupportAccess({ firm, reason: note ?? "" }));
}

/** Opens a support visit to a person of the firm (parity OP-017), with the reason the dialog asked for. */
export async function openVisitAction(user: string, _value?: string, note?: string): Promise<{ code: string | null }> {
  const opened = await openVisit({ user, reason: note ?? "" });
  return opened.ok ? { code: null } : { code: opened.code };
}
