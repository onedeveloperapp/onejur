"use server";

// The site's settings saved by the operator (SP-012, SP-013, SP-031); the static site regenerates by its tag.
import { revalidatePath, revalidateTag } from "next/cache";
import { saveSiteSettings } from "../../../../domains/site/index.ts";

export async function saveSiteAction(input: {
  name: string;
  cnpj: string;
  city: string;
  stage: "contact" | "signup";
}): Promise<{ code: string | null }> {
  const saved = await saveSiteSettings(input);
  if (!saved.ok) return { code: saved.code };
  revalidatePath("/admin/site");
  revalidateTag("site:configuracao", "max");
  return { code: null };
}
