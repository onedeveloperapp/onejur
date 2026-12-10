"use server";

// The change of device (parity ID-007, ID-040): the new factor is started and confirmed with the person's own session;
// the old one goes only once the new one answers, so the account is never without a factor (D3).
import { revalidatePath } from "next/cache";
import { confirmNewDevice, startNewDevice, type FactorStart } from "../../../../../domains/identidade/index.ts";

export async function startDeviceAction(): Promise<{ code: string | null; start: FactorStart | null }> {
  return startNewDevice();
}

export async function confirmDeviceAction(factorId: string, code: string): Promise<{ code: string | null }> {
  if (!/^[0-9a-f-]{36}$/u.test(factorId)) return { code: "failed" };
  const result = await confirmNewDevice(factorId, code.replace(/\s/gu, ""));
  if (!result.code) revalidatePath("/settings/seguranca");
  return result;
}
