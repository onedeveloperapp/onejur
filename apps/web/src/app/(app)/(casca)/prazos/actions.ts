"use server";

// The acts on a deadline (parity TB-037, TB-038, TB-039, TB-046): confirmed on the rule's day or another with why,
// done, opened again or cancelled with why, counted again (with the day of the intimation in the court's own system),
// or written for a lawsuit; a hearing registered, who goes and what it gave; a session of judgment and the word on oral
// argument. Through the courts' commands, which the database checks again.
import { revalidatePath } from "next/cache";
import {
  askDjenHistory,
  decidePath,
  readCourseNow,
  seeMovements,
  closeDeadline,
  decideFact,
  confirmDeadline,
  recountDeadline,
  reopenCase,
  requestPackage,
  askPackageSign,
  saveDeadline,
  saveHearing,
  saveHearingResult,
  saveReceipt,
  saveSession,
  setHearingAttendee,
  setSessionOral,
} from "../../../../domains/tribunais/index.ts";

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

const onCase = (caseId: string, ok: boolean, code: string | null): Outcome => {
  if (ok) {
    revalidatePath("/prazos");
    revalidatePath(`/casos/${caseId}`);
  }
  return { code: ok ? null : (code ?? "failed") };
};

export interface HearingInput {
  lawsuit: string;
  hearing: string | null;
  kind: "conciliacao" | "instrucao" | "una" | "outra";
  day: string;
  time: string;
  mode: "presencial" | "videoconferencia" | "hibrida";
  place: string;
  link: string;
}

export async function saveHearingAction(caseId: string, input: HearingInput): Promise<Outcome> {
  const r = await saveHearing(input);
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function attendeeAction(
  caseId: string,
  input: { hearing: string; user: string | null; contact: string | null; name: string; phone: string },
): Promise<Outcome> {
  const r = await setHearingAttendee(input);
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function hearingResultAction(
  caseId: string,
  input: {
    hearing: string;
    result: "acordo" | "sem_acordo" | "instrucao" | "sentenca" | "outro" | "cancelada";
    note: string;
    settlementCents: number | null;
    settlementDueOn: string | null;
  },
): Promise<Outcome> {
  const r = await saveHearingResult(input);
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function saveSessionAction(
  caseId: string,
  input: { lawsuit: string; sessionKind: "virtual" | "presencial"; day: string; hour: string; pautaOn: string | null },
): Promise<Outcome> {
  const r = await saveSession(input);
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function sessionOralAction(
  caseId: string,
  session: string,
  oral: "registered" | "declined" | "pending" | "withdrawn",
): Promise<Outcome> {
  const r = await setSessionOral({ session, oral });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function requestPackageAction(caseId: string, lawsuit: string): Promise<Outcome> {
  const r = await requestPackage({ lawsuit });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function signPackageAction(caseId: string, pkg: string): Promise<Outcome> {
  const r = await askPackageSign({ package: pkg });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function receiptAction(
  caseId: string,
  input: { lawsuit: string; number: string; day: string; before: boolean },
): Promise<Outcome> {
  const r = await saveReceipt(input);
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function factAction(
  caseId: string,
  input: { fact: string; how: "confirm" | "correct"; reason: string },
): Promise<Outcome> {
  const r = await decideFact(input);
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function reopenAction(caseId: string): Promise<Outcome> {
  const r = await reopenCase({ case: caseId });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function historyAction(caseId: string, lawsuit: string): Promise<Outcome> {
  const r = await askDjenHistory({ lawsuit });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function courseNowAction(caseId: string, lawsuit: string): Promise<Outcome> {
  const r = await readCourseNow({ lawsuit });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function movementsSeenAction(caseId: string, lawsuit: string): Promise<Outcome> {
  const r = await seeMovements({ lawsuit });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}

export async function pathAction(caseId: string, path: string, option: string): Promise<Outcome> {
  const r = await decidePath({ path, option });
  return onCase(caseId, r.ok, r.ok ? null : r.code);
}
