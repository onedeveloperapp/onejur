"use server";

// The person accepts the legal texts they read (parity ID-A01), then goes where they were going. A text that changed
// while they read is shown again, in its new version.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { acceptTerms, safeNext } from "../../../domains/identidade/index.ts";

export interface AcceptState {
  code: string | null;
}

export async function acceptAction(next: string, _previous: AcceptState, form: FormData): Promise<AcceptState> {
  const terms = form.getAll("term").filter((value): value is string => typeof value === "string");
  const done = await acceptTerms({ terms });
  if (!done.ok) return { code: done.code };
  if (done.data.owed) {
    revalidatePath("/aceite");
    return { code: "terms_changed" };
  }
  redirect(safeNext(next));
}
