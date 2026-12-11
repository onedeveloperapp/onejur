"use server";

// The acts of the person's own account (parity ID-007, ID-039, ID-040; D4), in the firm's settings and in the
// operator's console: the devices of the second factor, the address to sign in with and the photo. Each calls the
// identity domain, which the service or the database checks again.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../domains/documentos/index.ts";
import {
  askNewEmail,
  confirmNewDevice,
  removeDevice,
  removeMyPhoto,
  setMyPhoto,
  startNewDevice,
  type DeviceMode,
  type FactorStart,
} from "../../domains/identidade/index.ts";

const FACTOR = /^[0-9a-f-]{36}$/u;

function modeOf(value: DeviceMode): DeviceMode {
  return value === "add" ? "add" : "swap";
}

function refreshed(): void {
  revalidatePath("/settings", "layout");
  revalidatePath("/admin/conta");
}

export async function startDeviceAction(mode: DeviceMode): Promise<{ code: string | null; start: FactorStart | null }> {
  return startNewDevice(modeOf(mode));
}

export async function confirmDeviceAction(
  mode: DeviceMode,
  factorId: string,
  code: string,
): Promise<{ code: string | null }> {
  if (!FACTOR.test(factorId)) return { code: "failed" };
  const result = await confirmNewDevice(factorId, code.replace(/\s/gu, ""), modeOf(mode));
  if (!result.code) refreshed();
  return result;
}

export async function removeDeviceAction(factorId: string): Promise<{ code: string | null }> {
  if (!FACTOR.test(factorId)) return { code: "failed" };
  const result = await removeDevice(factorId);
  if (!result.code) refreshed();
  return result;
}

export async function askEmailAction(back: string, email: string): Promise<{ code: string | null }> {
  return askNewEmail(email, back);
}

export async function startPhotoAction(
  bytes: number,
): Promise<{ code: string } | { code: null; fileId: string; uploadUrl: string }> {
  const started = await startUpload({ purpose: "photo", name: "foto.png", mime: "image/png", bytes });
  return started.ok
    ? { code: null, fileId: started.data.fileId, uploadUrl: started.data.uploadUrl }
    : { code: started.code };
}

/** The bytes arrived: the file is finished and given as the person's photo. */
export async function setPhotoAction(fileId: string): Promise<{ code: string | null }> {
  const finished = await finishUpload({ fileId });
  if (!finished.ok) return { code: finished.code };
  const set = await setMyPhoto({ file: fileId });
  if (!set.ok) return { code: set.code };
  refreshed();
  return { code: null };
}

export async function removePhotoAction(): Promise<{ code: string | null }> {
  const removed = await removeMyPhoto({});
  if (!removed.ok) return { code: removed.code };
  refreshed();
  return { code: null };
}
