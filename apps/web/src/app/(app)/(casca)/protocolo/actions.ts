"use server";

// The acts of the filing queue (parity TB-087, TB-089): the firm's ways, a lawyer's way in a court's system, a batch
// approved at aal2 and a batch stopped; the lawyer's court login sealed or ended (custody 2), never kept nor logged here. Through the courts' commands, which the database checks again.
import { revalidatePath } from "next/cache";
import {
  approveBatch,
  confirmSubmission,
  declareLawyerCpf,
  endExtensionLink,
  endCourtLogin,
  giveBatchCode,
  giveCourtLogin,
  startCloudSignature,
  startExtensionLink,
  setFirmFilingWays,
  setMyFilingWay,
  stopBatch,
  submissionNotFiled,
} from "../../../../domains/tribunais/index.ts";

export type Outcome = { code: string | null };

const done = (ok: boolean, code: string | null): Outcome => {
  // The queue, the setups and the settings read these choices: every page is read again.
  if (ok) revalidatePath("/", "layout");
  return { code: ok ? null : (code ?? "failed") };
};

export async function firmWaysAction(ways: ("browser" | "extension" | "hand")[], aware: boolean): Promise<Outcome> {
  const r = await setFirmFilingWays({ ways, aware });
  return done(r.ok, r.ok ? null : r.code);
}

export async function myWayAction(
  court: string,
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro",
  way: "browser" | "extension" | "hand",
  aware: boolean,
): Promise<Outcome> {
  const r = await setMyFilingWay({ court, system, way, aware });
  return done(r.ok, r.ok ? null : r.code);
}

export async function approveAction(
  court: string,
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro",
  packages: string[],
): Promise<Outcome> {
  const r = await approveBatch({ court, system, packages });
  return done(r.ok, r.ok ? null : r.code);
}

export async function stopAction(batch: string): Promise<Outcome> {
  const r = await stopBatch({ batch });
  return done(r.ok, r.ok ? null : r.code);
}

export async function giveLoginAction(
  court: string,
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro",
  login: string,
  password: string,
): Promise<Outcome> {
  const r = await giveCourtLogin({ court, system, login, password });
  return done(r.ok, r.ok ? null : r.code);
}

export async function endLoginAction(connection: string): Promise<Outcome> {
  const r = await endCourtLogin({ connection });
  return done(r.ok, r.ok ? null : r.code);
}

export async function declareCpfAction(cpf: string): Promise<Outcome> {
  const r = await declareLawyerCpf({ cpf });
  return done(r.ok, r.ok ? null : r.code);
}

export async function authorizeAction(provider: string): Promise<{ code: string | null; url?: string }> {
  const r = await startCloudSignature({ provider });
  return r.ok ? { code: null, url: r.url } : { code: r.code };
}

export async function batchCodeAction(batch: string, code: string): Promise<Outcome> {
  const r = await giveBatchCode({ batch, code });
  return done(r.ok, r.ok ? null : r.code);
}

export async function confirmHeldAction(submission: string): Promise<Outcome> {
  const r = await confirmSubmission({ submission });
  return done(r.ok, r.ok ? null : r.code);
}

export async function notFiledAction(submission: string): Promise<Outcome> {
  const r = await submissionNotFiled({ submission });
  return done(r.ok, r.ok ? null : r.code);
}

export async function linkStartAction(): Promise<{ code: string | null; linkCode?: string; until?: string }> {
  const r = await startExtensionLink({});
  if (!r.ok) return { code: r.code };
  return { code: null, linkCode: r.data.code, until: r.data.until };
}

export async function linkEndAction(link: string): Promise<Outcome> {
  const r = await endExtensionLink({ link });
  return done(r.ok, r.ok ? null : r.code);
}
