"use server";

// The acts of the filing queue (parity TB-087, TB-089): the firm's ways, a lawyer's way in a court's system, a batch
// approved at aal2 and a batch stopped. Through the courts' commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { approveBatch, setFirmFilingWays, setMyFilingWay, stopBatch } from "../../../../domains/tribunais/index.ts";

export type Outcome = { code: string | null };

const done = (ok: boolean, code: string | null): Outcome => {
  if (ok) revalidatePath("/protocolo");
  return { code: ok ? null : (code ?? "failed") };
};

export async function firmWaysAction(ways: ("browser" | "extension" | "hand")[]): Promise<Outcome> {
  const r = await setFirmFilingWays({ ways });
  return done(r.ok, r.ok ? null : r.code);
}

export async function myWayAction(
  court: string,
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro",
  way: "browser" | "extension" | "hand",
): Promise<Outcome> {
  const r = await setMyFilingWay({ court, system, way });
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
