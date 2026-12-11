"use server";

// The acts of the people's pages (parity CA-092, CA-096): the list's filter, with what is searched kept in a cookie of
// /pessoas and never in the address; and a case opened from a person's page, through the cases' command, which the
// database checks again, the person going to the case.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { openCaseFor } from "../../../../domains/casos/index.ts";
import { PEOPLE_SEARCH_COOKIE, PEOPLE_SEARCH_MARK, PEOPLE_SEARCH_MAX, PEOPLE_SEARCH_SECONDS } from "./search.ts";

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};
const VIEW = /^(?:client|lead|unqualified|contact)$/u;

export async function searchPeopleAction(form: FormData): Promise<void> {
  const store = await cookies();
  const query = text(form, "busca").trim().slice(0, PEOPLE_SEARCH_MAX);
  const next = new URLSearchParams();
  const view = text(form, "ver");
  if (VIEW.test(view)) next.set("ver", view);
  if (query) {
    store.set(PEOPLE_SEARCH_COOKIE, query, {
      path: "/pessoas",
      maxAge: PEOPLE_SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", PEOPLE_SEARCH_MARK);
  } else {
    store.delete({ name: PEOPLE_SEARCH_COOKIE, path: "/pessoas" });
  }
  const address = next.toString();
  redirect(address ? `/pessoas?${address}` : "/pessoas");
}

export interface OpenForState {
  code: string | null;
}

/** Opens a case for the person of the page and goes to it; a refusal comes back with its code. */
export async function openCaseForAction(_previous: OpenForState, form: FormData): Promise<OpenForState> {
  const opened = await openCaseFor({
    area: text(form, "area"),
    person: text(form, "person"),
    note: text(form, "note"),
  });
  if (!opened.ok) return { code: opened.code };
  revalidatePath("/casos");
  revalidatePath("/pessoas");
  redirect(`/casos/${opened.data.id}`);
}
