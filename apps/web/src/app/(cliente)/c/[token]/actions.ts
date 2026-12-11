"use server";

// The client's acts on their link (parity CA-071): send a document the case asks, or say they do not have one that is
// not essential. The token comes with each call and the database resolves it again; nothing of the client is kept here.
import { revalidatePath } from "next/cache";
import { finishLinkUpload, sayNotHave, startLinkUpload } from "../../../../domains/casos/index.ts";

export type ClientOutcome<T> = { ok: true; data: T } | { ok: false; code: string };

export async function startUploadAction(
  token: string,
  input: { need: string; name: string; mime: string; bytes: number },
): Promise<ClientOutcome<{ fileId: string; uploadUrl: string }>> {
  return startLinkUpload(token, input);
}

export async function finishUploadAction(token: string, fileId: string): Promise<ClientOutcome<{ state: string }>> {
  const done = await finishLinkUpload(token, fileId);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

export async function notHaveAction(token: string, need: string): Promise<ClientOutcome<{ state: string }>> {
  const done = await sayNotHave(token, need);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}
