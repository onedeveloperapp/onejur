"use server";

// The operator publishes a legal text (parity OP-024, OP-049; D9): a new version, frozen and in force at once, and the
// site's page of it regenerated.
import { revalidatePath, revalidateTag } from "next/cache";
import { publishConsentTerm } from "../../../../domains/operador/index.ts";

export async function publishTermAction(input: {
  key: string;
  title: string;
  body: string;
}): Promise<{ code: string | null; version: number | null }> {
  const done = await publishConsentTerm(input);
  if (!done.ok) return { code: done.code, version: null };
  revalidatePath("/admin/termos");
  // The site's legal pages are static: the new version reaches them by their tag (SP-006).
  revalidateTag("site:termos", "max");
  return { code: null, version: done.data.version };
}
