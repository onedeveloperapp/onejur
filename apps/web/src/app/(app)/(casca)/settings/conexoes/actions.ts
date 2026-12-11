"use server";

// The act of "Conexões" (parity ID-045): ending an account of the firm at a vendor, through the identity domain's
// command, which the database checks again (who manages the firm account, at aal2).
import { revalidatePath } from "next/cache";
import { disconnectConnection } from "../../../../../domains/identidade/index.ts";

export async function disconnectAction(connection: string): Promise<{ code: string | null }> {
  const ended = await disconnectConnection({ connection });
  if (!ended.ok) return { code: ended.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}
