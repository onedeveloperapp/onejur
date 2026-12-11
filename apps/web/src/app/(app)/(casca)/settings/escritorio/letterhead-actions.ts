"use server";

// The acts of the letterhead's card (parity ID-033): the firm's Word document or PDF reserved and finished through the
// documents' commands (the purpose letterhead), then given as the firm's letterhead, which queues OneJur's copy of the
// paper; the paper confirmed once the person saw the page of example; the letterhead removed. Each through the identity
// domain's command, which the database checks again (who manages the firm account, the second factor, never a visit).
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import {
  confirmFirmLetterhead,
  removeFirmLetterhead,
  setFirmLetterhead,
} from "../../../../../domains/identidade/index.ts";
import type { BrandOutcome } from "./brand-actions.ts";

function refreshed(): void {
  revalidatePath("/settings/escritorio");
  revalidatePath("/configurar");
}

export async function startLetterheadAction(
  name: string,
  mime: string,
  bytes: number,
): Promise<BrandOutcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "letterhead", name: name.slice(0, 200) || "timbrado", mime, bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishLetterheadAction(fileId: string): Promise<BrandOutcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function setLetterheadAction(fileId: string): Promise<BrandOutcome<null>> {
  const set = await setFirmLetterhead({ file: fileId });
  if (!set.ok) return { ok: false, code: set.code };
  refreshed();
  return { ok: true, data: null };
}

export async function confirmLetterheadAction(): Promise<BrandOutcome<null>> {
  const confirmed = await confirmFirmLetterhead({});
  if (!confirmed.ok) return { ok: false, code: confirmed.code };
  refreshed();
  return { ok: true, data: null };
}

export async function removeLetterheadAction(): Promise<BrandOutcome<null>> {
  const removed = await removeFirmLetterhead({});
  if (!removed.ok) return { ok: false, code: removed.code };
  refreshed();
  return { ok: true, data: null };
}
