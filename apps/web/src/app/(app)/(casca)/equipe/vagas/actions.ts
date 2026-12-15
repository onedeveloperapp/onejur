"use server";

// The acts of the hiring's page and panels (parity TR-067 to TR-071): each through the team's commands, which the
// database checks again (who manages the selection, or who sees the vacancy); the page read again after an act, and
// the live mark `equipe` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  addCandidate,
  candidateNotFollowed,
  closeVacancy,
  commentCandidate,
  correctMark,
  leaveTalentBank,
  moveCandidate,
  publishVacancy,
  saveVacancy,
  startResumeUpload,
} from "../../../../../domains/equipe/index.ts";

type Settled = { code: string | null };

/** The code of a refusal, the first field's when the input itself was refused. */
function codeOf(result: { ok: false; code: string; fields?: Record<string, string> }): string {
  if (result.code !== "invalid") return result.code;
  const field = Object.keys(result.fields ?? {})[0]?.split(".")[0];
  return field ? `${field === "cost_center_id" ? "cost_center" : field}_invalid` : "invalid";
}

function settled(result: { ok: true } | { ok: false; code: string; fields?: Record<string, string> }): Settled {
  if (!result.ok) return { code: codeOf(result) };
  revalidatePath("/equipe/vagas", "layout");
  return { code: null };
}

export async function saveVacancyAction(
  input: Record<string, unknown>,
): Promise<{ code: string | null; id: string | null }> {
  const result = await saveVacancy(input);
  if (!result.ok) return { code: codeOf(result), id: null };
  revalidatePath("/equipe/vagas", "layout");
  return { code: null, id: result.data.id };
}

export async function publishVacancyAction(id: string): Promise<Settled> {
  return settled(await publishVacancy({ id }));
}

export async function closeVacancyAction(id: string): Promise<Settled> {
  return settled(await closeVacancy({ id }));
}

export async function startResumeAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<{ code: null; fileId: string; uploadUrl: string } | { code: string }> {
  const started = await startResumeUpload(file);
  if (!started.ok) return { code: started.code };
  return { code: null, fileId: started.data.fileId, uploadUrl: started.data.uploadUrl };
}

export async function addCandidateAction(vacancy: string, input: Record<string, unknown>): Promise<Settled> {
  return settled(await addCandidate({ ...input, vacancy }));
}

export async function bringFromBankAction(vacancy: string, candidate: string): Promise<Settled> {
  return settled(await addCandidate({ vacancy, source: "banco", candidate }));
}

/** The board's move: a person's, kept or refused (the card goes back). */
export async function moveCandidateAction(candidate: string, stage: string): Promise<Settled> {
  return settled(await moveCandidate({ candidate, stage }));
}

export async function moveFormAction(input: { candidate: string; stage: string }): Promise<Settled> {
  return settled(await moveCandidate(input));
}

export async function notFollowedAction(candidate: string): Promise<Settled> {
  return settled(await candidateNotFollowed({ candidate }));
}

export async function correctMarkAction(input: { mark: string; state: string; reason: string }): Promise<Settled> {
  return settled(await correctMark(input));
}

export async function commentAction(input: { candidate: string; body: string }): Promise<Settled> {
  return settled(await commentCandidate(input));
}

export async function leaveBankAction(candidate: string): Promise<Settled> {
  return settled(await leaveTalentBank({ candidate }));
}
