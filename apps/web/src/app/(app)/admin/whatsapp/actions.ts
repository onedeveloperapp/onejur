"use server";

// The operator's acts on OneJur's own WhatsApp (the user, 2026-12-15): link it by the QR, stop a linking, cut it.
import { revalidatePath } from "next/cache";
import { beginPlatformLink, cancelPlatformLink, disconnectPlatformNumber } from "../../../../domains/operador/index.ts";

export async function beginPlatformLinkAction(): Promise<{ code: string | null }> {
  const done = await beginPlatformLink({});
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/whatsapp");
  return { code: null };
}

export async function cancelPlatformLinkAction(link: string): Promise<{ code: string | null }> {
  const done = await cancelPlatformLink({ link });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/whatsapp");
  return { code: null };
}

export async function disconnectPlatformNumberAction(): Promise<{ code: string | null }> {
  const done = await disconnectPlatformNumber({});
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/whatsapp");
  return { code: null };
}
