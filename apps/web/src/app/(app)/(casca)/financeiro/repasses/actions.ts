"use server";

// The acts on the clients' parts (FI-057 to FI-059, FI-063), each through the books' commands, which the database checks
// again: a part passed on, a part held decided, a minor's order recorded, a statement of account asked. The pages of
// the books and the case are read again after an act; the live mark `financeiro` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  dayOfText,
  decideHeldShare,
  issueClientPaper,
  recordMinorOrder,
  recordSharePaid,
} from "../../../../../domains/financeiro/index.ts";

const todayInBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

function settled(result: { ok: true } | { ok: false; code: string }): { code: string | null } {
  if (!result.ok) return { code: result.code };
  revalidatePath("/financeiro", "layout");
  revalidatePath("/casos/[id]", "page");
  return { code: null };
}

export async function sharePaidAction(share: string, _value?: string, note?: string): Promise<{ code: string | null }> {
  const typed = (note ?? "").trim();
  const paidOn = typed === "" ? todayInBrasilia() : dayOfText(typed);
  if (!paidOn) return { code: "paid_on" };
  return settled(await recordSharePaid({ share, paidOn }));
}

export async function shareHoldAction(share: string, value?: string): Promise<{ code: string | null }> {
  return settled(await decideHeldShare({ share, decision: value }));
}

export async function shareMinorAction(share: string, value?: string): Promise<{ code: string | null }> {
  return settled(await recordMinorOrder({ share, order: value }));
}

export async function paperIssueAction(paper: string): Promise<{ code: string | null }> {
  return settled(await issueClientPaper({ paper }));
}
