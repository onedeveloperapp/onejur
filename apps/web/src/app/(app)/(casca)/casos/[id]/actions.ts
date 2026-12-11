"use server";

// The acts of the client's link on a case (parity CA-063, CA-064): made, sent and ended through the cases' commands,
// which the database checks again. The token goes back to the person's screen this once and is never kept here.
import { revalidatePath } from "next/cache";
import { endClientLink, makeClientLink, markLinkSent } from "../../../../../domains/casos/index.ts";

export type LinkOutcome<T> = { ok: true; data: T } | { ok: false; code: string };

export async function makeClientLinkAction(caseId: string): Promise<LinkOutcome<{ token: string; expiresAt: string }>> {
  const made = await makeClientLink({ case: caseId });
  if (!made.ok) return { ok: false, code: made.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: { token: made.data.token, expiresAt: made.data.expiresAt } };
}

export async function markLinkSentAction(caseId: string, how: "copied" | "whatsapp"): Promise<LinkOutcome<null>> {
  const sent = await markLinkSent({ case: caseId, how });
  if (!sent.ok) return { ok: false, code: sent.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function endClientLinkAction(caseId: string): Promise<LinkOutcome<null>> {
  const ended = await endClientLink({ case: caseId });
  if (!ended.ok) return { ok: false, code: ended.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}
