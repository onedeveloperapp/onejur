"use server";

// The test court's acts by its link (parity TB-105): a filing received with its number, and a step of the court. The
// token comes with each call and the database resolves it again.
import { revalidatePath } from "next/cache";
import { testCourtReceive, testCourtStep } from "../../../../domains/tribunais/index.ts";

export type CourtOutcome = { ok: true; text: string } | { ok: false; code: string };

export async function receiveAction(token: string, submission: string): Promise<CourtOutcome> {
  const r = await testCourtReceive(token, submission);
  if (!r.ok) return r;
  revalidatePath(`/t/${token}`);
  return { ok: true, text: r.data.number };
}

export async function stepAction(token: string, lawsuit: string, step: string): Promise<CourtOutcome> {
  const r = await testCourtStep(token, lawsuit, step);
  if (!r.ok) return r;
  revalidatePath(`/t/${token}`);
  return { ok: true, text: r.data.step };
}
