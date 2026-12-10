"use server";

// Confirming the second factor just started (parity ID-007; D3).
import { redirect } from "next/navigation";
import { confirmFactor } from "../../../domains/identidade/index.ts";

export async function confirmFactorAction(
  factorId: string,
  _previous: { code: string | null },
  form: FormData,
): Promise<{ code: string | null }> {
  const { code } = await confirmFactor(factorId, String(form.get("code") ?? "").replace(/\s/gu, ""));
  if (code) return { code };
  redirect("/inicio");
}
