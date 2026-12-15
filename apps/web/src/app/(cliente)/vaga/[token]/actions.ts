"use server";

// The acts of a vacancy's public page (parity TR-068): the résumé reserved and the address its bytes go to, then the
// candidacy sent. The token comes with each call and the database resolves it again; nothing of the person is kept
// here, and nothing reaches the platform's own trackers (none runs on a page by token).
import { applyToVacancy, startApplicationUpload } from "../../../../domains/equipe/index.ts";

export type PageOutcome<T> = { ok: true; data: T } | { ok: false; code: string };

export async function startApplicationAction(
  token: string,
  file: { name: string; mime: string; bytes: number },
): Promise<PageOutcome<{ fileId: string; uploadUrl: string }>> {
  return startApplicationUpload(token, file);
}

export async function applyAction(
  token: string,
  input: { name: string; email: string; phone: string; bank: boolean; bank_text: string; file: string },
): Promise<PageOutcome<{ state: string }>> {
  return applyToVacancy(token, input);
}
