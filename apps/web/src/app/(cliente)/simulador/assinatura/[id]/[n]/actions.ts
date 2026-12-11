"use server";

// A signer answers on the signature platform's stand-in (SIGNATURES_SIMULATOR): the command refuses outside the
// stand-in's environment, and the database checks the envelope and the position again.
import { answerSimulator } from "../../../../../../domains/casos/index.ts";

export async function answerAction(
  id: string,
  position: number,
  answer: "sign" | "refuse",
): Promise<{ ok: true; status: string } | { ok: false; code: string }> {
  return answerSimulator(id, position, answer);
}
