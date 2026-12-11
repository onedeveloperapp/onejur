"use server";

// The acts of "Conexões" (parity ID-045, ID-059, ID-060): ending an account of the firm at a vendor, or a lawyer's
// custody, through the identity domain's commands, which the database checks again (an account: who manages the firm
// account, at aal2; a custody: its lawyer, a sócio or who manages).
import { revalidatePath } from "next/cache";
import { disconnectConnection, endCustody } from "../../../../../domains/identidade/index.ts";

export async function disconnectAction(connection: string): Promise<{ code: string | null }> {
  const ended = await disconnectConnection({ connection });
  if (!ended.ok) return { code: ended.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}

export async function endCustodyAction(connection: string): Promise<{ code: string | null }> {
  const ended = await endCustody({ connection });
  if (!ended.ok) return { code: ended.code };
  revalidatePath("/settings/conexoes");
  return { code: null };
}
