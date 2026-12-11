"use server";

// The acts of the brand's card (parity ID-032): the logo's file reserved and finished through the documents' commands
// (the purpose brand: a PNG the browser prepared), then given as the firm's logo with the colour the browser read, and
// the colour chosen or given back, each through the identity domain's command, which the database checks again.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import { setFirmColor, setFirmLogo } from "../../../../../domains/identidade/index.ts";

export type BrandOutcome<T> = { ok: true; data: T } | { ok: false; code: string };

function refreshed(): void {
  revalidatePath("/settings/escritorio");
  revalidatePath("/configurar");
}

export async function startLogoAction(bytes: number): Promise<BrandOutcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "brand", name: "logo.png", mime: "image/png", bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishLogoAction(fileId: string): Promise<BrandOutcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function setLogoAction(fileId: string, color: string | null): Promise<BrandOutcome<null>> {
  const set = await setFirmLogo({ file: fileId, color });
  if (!set.ok) return { ok: false, code: set.code };
  refreshed();
  return { ok: true, data: null };
}

export async function setColorAction(color: string | null): Promise<BrandOutcome<null>> {
  const set = await setFirmColor({ color });
  if (!set.ok) return { ok: false, code: set.code };
  refreshed();
  return { ok: true, data: null };
}
