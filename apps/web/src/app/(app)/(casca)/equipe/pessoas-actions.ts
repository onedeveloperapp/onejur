"use server";

// The acts of the Time's panels (parity TR-061 to TR-063): the document of an admission through the documents' door (the
// purpose team) and read by OneJur, the admission with its invitation, the bond and the exit, each through the team's
// commands, which the database checks again; the team's pages read again after an act, and the live mark `equipe`
// moves the others' screens.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../domains/documentos/index.ts";
import {
  admitPerson,
  dayWord,
  registerExit,
  requestAdmissionReading,
  savePerson,
  type AdmitOutcome,
} from "../../../../domains/equipe/index.ts";
import { requestOrigin } from "../../../../infra/session.ts";
import type { Outcome } from "../../../../ui/read-document.tsx";

/** A refusal's code; a field the form's schema refused is said by its name. */
function codeOf(result: { code: string; fields?: Record<string, string> }): string {
  return result.code === "invalid"
    ? (Object.keys(result.fields ?? {})[0]
        ?.split(".")
        .at(-1) ?? "invalid")
    : result.code;
}

export async function startTeamFileAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "team", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishTeamFileAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function readAdmissionAction(fileId: string): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestAdmissionReading({ fileId });
  return asked.ok ? { ok: true, data: asked.data } : { ok: false, code: asked.code };
}

export async function admitAction(input: Record<string, unknown>): Promise<AdmitOutcome> {
  const result = await admitPerson(input);
  if (!result.ok) return { code: codeOf(result), field: codeOf(result) };
  revalidatePath("/equipe", "layout");
  const link = result.data.token ? `${await requestOrigin()}/convite/${result.data.token}` : null;
  return {
    code: null,
    name: String(input.name ?? "").trim(),
    email: result.data.invitation && typeof input.email === "string" ? input.email.trim().toLowerCase() : null,
    link,
    pops: result.data.pops,
  };
}

export async function savePersonAction(input: {
  person: string;
  fields: Record<string, unknown>;
}): Promise<{ code: string | null }> {
  const result = await savePerson(input);
  if (!result.ok) return { code: codeOf(result) };
  revalidatePath("/equipe", "layout");
  return { code: null };
}

export async function exitAction(input: {
  person: string;
  on: string;
  reason: string;
}): Promise<{ code: string | null; ends: string | null }> {
  const result = await registerExit(input);
  if (!result.ok) return { code: codeOf(result), ends: null };
  revalidatePath("/equipe", "layout");
  const ends = result.data.endsAt;
  return {
    code: null,
    ends: ends ? dayWord(new Date(ends).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })) : null,
  };
}
