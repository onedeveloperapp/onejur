"use server";

// The one click of the summary's stop page (parity TR-080): stops that person's weekly summary, by the token.
import { stopWeeklyDigest } from "../../../../domains/gestao/index.ts";

export async function stopDigestAction(token: string): Promise<{ ok: boolean }> {
  const outcome = await stopWeeklyDigest(String(token ?? "")).catch(() => null);
  return { ok: outcome === "stopped" || outcome === "already" };
}
