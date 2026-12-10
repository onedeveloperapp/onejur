"use server";

// Ending a support visit (parity OP-017), from the band the frame shows while it lasts: the operator goes back to the
// dossier of the firm visited, or to the list when there was no visit left to end.
import { redirect } from "next/navigation";
import { endVisit } from "../../domains/operador/index.ts";

export async function endVisitAction(): Promise<void> {
  const ended = await endVisit();
  redirect(ended.ok && ended.data.firm ? `/admin/escritorios/${ended.data.firm}` : "/admin/escritorios");
}
