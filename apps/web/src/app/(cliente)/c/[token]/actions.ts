"use server";

// The client's acts on their link (parity CA-071, CA-073): send a document the case asks, or say they do not have one
// that is not essential; tell what happened, written or in an audio; confirm the order of the facts or say what is wrong. The token comes with each call and the database resolves it again; nothing of the client is kept here.
import { revalidatePath } from "next/cache";
import {
  answerLinkOrder,
  answerLinkPieceFacts,
  answerLinkQuestion,
  finishLinkAccountAudio,
  finishLinkUpload,
  sayNotHave,
  startLinkAccountAudio,
  startLinkUpload,
  stopLinkNotices,
  chooseLinkMarketing,
  writeLinkAccount,
} from "../../../../domains/casos/index.ts";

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

export async function writeAccountAction(token: string, text: string): Promise<ClientOutcome<{ id: string }>> {
  const done = await writeLinkAccount(token, text);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

export async function startAudioAction(
  token: string,
  input: { name: string; mime: string; bytes: number },
): Promise<ClientOutcome<{ fileId: string; uploadUrl: string }>> {
  return startLinkAccountAudio(token, input);
}

export async function finishAudioAction(token: string, fileId: string): Promise<ClientOutcome<{ state: string }>> {
  const done = await finishLinkAccountAudio(token, fileId);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

export async function answerOrderAction(
  token: string,
  input: { answer: "confirmed" | "contested"; note?: string },
): Promise<ClientOutcome<{ answer: string }>> {
  const done = await answerLinkOrder(token, input);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

export async function answerQuestionAction(
  token: string,
  input: { question: string; text: string },
): Promise<ClientOutcome<{ complete: boolean }>> {
  const done = await answerLinkQuestion(token, input);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

/** The client stops the process notices on WhatsApp, or takes them back (parity AT-058). */
export async function noticesAction(token: string, stop: boolean): Promise<ClientOutcome<{ stopped: boolean }>> {
  const done = await stopLinkNotices(token, { stop });
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

/** The client says no to the firm's news, or wants it again (parity CA-099): the notices of the case stay as they are. */
export async function marketingAction(
  token: string,
  off: boolean,
): Promise<ClientOutcome<{ said: "off" | "on" | "unchanged" }>> {
  const done = await chooseLinkMarketing(token, { off });
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}

/** The client confirms the facts of the petition, or says what is wrong (IA-044). */
export async function answerFactsAction(
  token: string,
  input: { answer: "confirmed" | "contested"; note?: string },
): Promise<ClientOutcome<{ answer: string }>> {
  const done = await answerLinkPieceFacts(token, input);
  if (done.ok) revalidatePath(`/c/${token}`);
  return done;
}
