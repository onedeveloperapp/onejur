"use server";

// The acts on the firm's publications (parity TB-023, TB-024, TB-043): a triage, an acknowledgement, a deadline
// publication said to open none, and the DJEN read now. Through the courts' commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ackPublication,
  readDjenNow,
  sayJudgment,
  settlePublicationDeadline,
  triagePublication,
  type PublicationCategory,
} from "../../../../domains/tribunais/index.ts";
import { SEARCH_COOKIE, SEARCH_LEAST, SEARCH_MARK, SEARCH_MAX, SEARCH_SECONDS } from "./search.ts";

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

const VIEW = /^(?:ciencia|sem_prazo|lendo|triadas|canceladas)$/u;

/**
 * The search by the lawsuit's number: the view goes in the address, the digits in a cookie of /publicacoes (the
 * request's body, never the address). Fewer than seven digits, or none, ends the search.
 */
export async function searchPublicationsAction(form: FormData): Promise<void> {
  const store = await cookies();
  const asked = form.get("numero");
  const digits = (typeof asked === "string" ? asked : "").replace(/\D/gu, "").slice(0, SEARCH_MAX);
  const view = form.get("ver");
  const next = new URLSearchParams();
  if (typeof view === "string" && VIEW.test(view)) next.set("ver", view);
  if (digits.length >= SEARCH_LEAST && form.get("limpar") === null) {
    store.set(SEARCH_COOKIE, digits, {
      path: "/publicacoes",
      maxAge: SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", SEARCH_MARK);
  } else {
    store.delete({ name: SEARCH_COOKIE, path: "/publicacoes" });
  }
  const address = next.toString();
  redirect(address ? `/publicacoes?${address}` : "/publicacoes");
}
