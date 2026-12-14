"use server";

// The one click of the e-mail's stop page (parity TR-044): stops that person's e-mail of the morning, by the token.
import { stopMorningEmail } from "../../../../domains/agenda/index.ts";

export async function stopAction(token: string): Promise<{ ok: boolean }> {
  const outcome = await stopMorningEmail(String(token ?? "")).catch(() => null);
  return { ok: outcome === "stopped" || outcome === "already" };
}
