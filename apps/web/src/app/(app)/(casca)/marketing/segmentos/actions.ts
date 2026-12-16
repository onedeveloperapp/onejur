"use server";

// The acts of the Segments (parity MK-029, MK-030): a segment saved, archived with its reason or brought back, and the
// marketing term accepted for the firm, each through the marketing domain's commands, which the database checks again.
// The page reads again after one.
import { revalidatePath } from "next/cache";
import {
  acceptMarketingTerm,
  archiveSegment,
  restoreSegment,
  saveSegment,
  type SegmentFilters,
} from "../../../../../domains/marketing/index.ts";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing/segmentos");
  return { code: null };
}

export async function saveSegmentAction(input: {
  segment: string | null;
  name: string;
  filters: SegmentFilters;
}): Promise<Settled> {
  return settled(await saveSegment(input));
}

export async function archiveSegmentAction(segment: string, _value?: string, reason?: string): Promise<Settled> {
  return settled(await archiveSegment({ segment, reason: reason ?? "" }));
}

export async function restoreSegmentAction(segment: string): Promise<Settled> {
  return settled(await restoreSegment({ segment }));
}

export async function acceptTermAction(term: string): Promise<Settled> {
  return settled(await acceptMarketingTerm({ term }));
}
