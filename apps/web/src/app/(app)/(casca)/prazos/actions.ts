"use server";

// The acts on a deadline (parity TB-037, TB-038, TB-039, TB-046): confirmed on the rule's day or another with why,
// done, opened again or cancelled with why, counted again (with the day of the intimation in the court's own system),
// or written for a lawsuit. Through the courts' commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { closeDeadline, confirmDeadline, recountDeadline, saveDeadline } from "../../../../domains/tribunais/index.ts";

export type Outcome = { code: string | null };

const done = (ok: boolean, code: string | null): Outcome => {
  if (ok) revalidatePath("/prazos");
  return { code: ok ? null : (code ?? "failed") };
};

export async function confirmAction(deadline: string, day: string, reason: string): Promise<Outcome> {
  const r = await confirmDeadline({ deadline, day, reason });
  return done(r.ok, r.ok ? null : r.code);
}

export async function closeAction(
  deadline: string,
  how: "done" | "reopen" | "cancel",
  reason: string,
): Promise<Outcome> {
  const r = await closeDeadline({ deadline, how, reason });
  return done(r.ok, r.ok ? null : r.code);
}

export async function recountAction(deadline: string, portalOn: string | null): Promise<Outcome> {
  const r = await recountDeadline({ deadline, portalOn });
  return done(r.ok, r.ok ? null : r.code);
}

export interface NewDeadline {
  lawsuit: string;
  act: string | null;
  title: string;
  days: number | null;
  counting: "business" | "calendar" | null;
  startOn: string | null;
  publication: string | null;
}

export async function saveDeadlineAction(caseId: string, input: NewDeadline): Promise<Outcome> {
  const r = await saveDeadline(input);
  if (r.ok) {
    revalidatePath("/prazos");
    revalidatePath(`/casos/${caseId}`);
  }
  return { code: r.ok ? null : r.code };
}
