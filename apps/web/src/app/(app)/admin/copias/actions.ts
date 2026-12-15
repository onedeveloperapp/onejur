"use server";

// The operator's acts on the copies (parity OP-033): a copy now, said where the operator pressed it, and the link of a
// kept dump, for an hour.
import { LOCALE } from "@onejur/content";
import { revalidatePath } from "next/cache";
import { backupLink, backupNow, copiasRefusal, copiasWords as t } from "../../../../domains/copias/index.ts";

const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

export async function copyNowAction(): Promise<{ line: string | null; error: string | null }> {
  const done = await backupNow({});
  if (!done.ok) return { line: null, error: copiasRefusal(done.code) };
  revalidatePath("/admin/copias");
  if (done.data.outcome === "waiting") return { line: t("dumps.now_waiting"), error: null };
  const time = TIME.format(new Date());
  return { line: t(done.data.up ? "dumps.now_queued" : "dumps.now_queued_down", { time }), error: null };
}

export async function dumpLinkAction(run: number): Promise<{ url: string | null; error: string | null }> {
  const done = await backupLink({ run });
  if (!done.ok) return { url: null, error: copiasRefusal(done.code) };
  return { url: done.data.url, error: null };
}
