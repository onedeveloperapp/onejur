"use server";

// The simulator's page plays a client writing to the firm's simulated number (parity AT-006), only where the simulator
// stands: the delivery the vendor would post, applied as the simulator's.
import { revalidatePath } from "next/cache";
import { simulateClient, simulateClientFile } from "../../../../../domains/atendimento/index.ts";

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

/** The simulated client sends a file: a photo or a PDF, with an optional caption (parity AT-006, AT-012). */
export async function fileAction(form: FormData): Promise<{ ok: true } | { ok: false; code: string }> {
  const file = form.get("arquivo");
  const value = (name: string) => {
    const got = form.get(name);
    return typeof got === "string" ? got : "";
  };
  if (!(file instanceof File) || file.size === 0) return { ok: false, code: "invalid" };
  const phoneNumberId = value("numero");
  const done = await simulateClientFile({
    phoneNumberId,
    phone: value("de").replace(/\D/gu, ""),
    name: value("nome"),
    fileName: file.name || "arquivo",
    mime: (file.type || "application/octet-stream").toLowerCase(),
    bytes: new Uint8Array(await file.arrayBuffer()),
    caption: value("legenda"),
  });
  if (done.ok) revalidatePath(`/simulador/whatsapp/${phoneNumberId}`);
  return done;
}
