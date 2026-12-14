"use server";

// The acts on the firm's publications (parity TB-023, TB-024, TB-043): a triage, an acknowledgement, a deadline
// publication said to open none, and the DJEN read now. Through the courts' commands, which the database checks again.
import { revalidatePath } from "next/cache";
import {
  ackPublication,
  readDjenNow,
  sayJudgment,
  settlePublicationDeadline,
  triagePublication,
  type PublicationCategory,
} from "../../../../domains/tribunais/index.ts";

export type Outcome = { code: string | null; count?: number };

const done = (ok: boolean, code: string | null): Outcome => {
  if (ok) {
    revalidatePath("/publicacoes");
    revalidatePath("/prazos");
  }
  return { code: ok ? null : (code ?? "failed") };
};

export async function triageAction(publication: string, category: PublicationCategory): Promise<Outcome> {
  const r = await triagePublication({ publication, category });
  return done(r.ok, r.ok ? null : r.code);
}

export async function ackAction(publication: string): Promise<Outcome> {
  const r = await ackPublication({ publication });
  return done(r.ok, r.ok ? null : r.code);
}

export async function noDeadlineAction(publication: string, reason: string): Promise<Outcome> {
  const r = await settlePublicationDeadline({ publication, deadline: null, reason });
  return done(r.ok, r.ok ? null : r.code);
}

export async function readNowAction(): Promise<Outcome> {
  const r = await readDjenNow({ registration: null });
  if (!r.ok) return { code: r.code };
  revalidatePath("/publicacoes");
  return { code: null, count: r.data.count };
}

export async function judgmentAction(
  publication: string,
  is: boolean,
  result: "procedente" | "parcial" | "improcedente" | null,
): Promise<Outcome> {
  const r = await sayJudgment({ publication, is, result });
  return done(r.ok, r.ok ? null : r.code);
}
