"use server";

// The acts of "Preencher por um documento" (parity IA-064, ID-023): the file to be read is reserved and finished
// through the documents' commands, and the reading of a paper of the firm is asked through the AI domain's; the
// database checks the firm, who manages it, the purpose and the day's limit again, and fills by itself what the firm's
// record lacks. The island waits for the reading by its id.
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import { requestReading } from "../../../../../domains/ia/index.ts";
import type { Outcome } from "../../../../../ui/read-document.tsx";

export async function startReadingAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "reading", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishReadingAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function requestReadingAction(fileId: string): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestReading({ fileId, reading: "firm_paper" });
  return asked.ok ? { ok: true, data: asked.data } : { ok: false, code: asked.code };
}
