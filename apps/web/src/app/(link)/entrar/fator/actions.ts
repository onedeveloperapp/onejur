"use server";

// The challenge of the second factor at sign in (parity ID-008).
import { redirect } from "next/navigation";
import { answerChallenge, safeNext } from "../../../../domains/identidade/index.ts";

export async function challengeAction(
  next: string,
  _previous: { code: string | null },
  form: FormData,
): Promise<{ code: string | null }> {
  const { code } = await answerChallenge(String(form.get("code") ?? "").replace(/\s/gu, ""));
  if (code === "factor_missing") redirect("/fator");
  if (code) return { code };
  redirect(safeNext(next));
}
