"use server";

// The simulator's page plays a client writing to the firm's simulated number (parity AT-006), only where the simulator
// stands: the delivery the vendor would post, applied as the simulator's.
import { revalidatePath } from "next/cache";
import { simulateClient } from "../../../../../domains/atendimento/index.ts";

export async function sayAction(input: {
  phoneNumberId: string;
  phone: string;
  name: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  const done = await simulateClient(input);
  if (done.ok) revalidatePath(`/simulador/whatsapp/${input.phoneNumberId}`);
  return done;
}
