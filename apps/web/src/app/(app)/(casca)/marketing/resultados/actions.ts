"use server";

// The acts of Resultados por canal (parity MK-037, MK-038): a cost of marketing given its channel, or OneJur's
// proposals confirmed together, through the marketing domain's commands, which the database checks again. The page
// and the bills read again after one.
import { revalidatePath } from "next/cache";
import { confirmCostChannels, setCostChannel } from "../../../../../domains/marketing/index.ts";

export async function setCostChannelAction(input: {
  kind: "bill" | "entry";
  id: string;
  channel: "ads" | "organic" | "general";
}): Promise<{ code: string | null }> {
  const result = await setCostChannel(input);
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing/resultados");
  revalidatePath("/financeiro/contas");
  return { code: null };
}

export async function confirmCostChannelsAction(rows: string[]): Promise<{ code: string | null; count?: number }> {
  const result = await confirmCostChannels({ rows });
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing/resultados");
  revalidatePath("/financeiro/contas");
  return { code: null, count: result.data.count };
}
