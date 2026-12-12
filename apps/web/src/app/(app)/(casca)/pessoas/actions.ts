"use server";

// The acts of the people's pages (parity CA-092, CA-095, CA-096, CA-099): the list's filter, with what is searched
// kept in a cookie of /pessoas and never in the address; a person registered from their documents; a case opened from
// a person's page; and the person's word about marketing. Each through the cases' commands, which the database checks
// again.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { READ_PERSON_FIELDS } from "@onejur/rules/reading";
import { erasePerson, openCaseFor, savePerson, setPersonMarketing } from "../../../../domains/casos/index.ts";
import type { OpenState } from "../casos/actions.ts";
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

/** Registers the person and goes to their page; a refusal comes back to the form, with what was typed kept. */
export async function savePersonAction(_previous: OpenState, form: FormData): Promise<OpenState> {
  let read: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text(form, "read") || "{}");
    if (parsed && typeof parsed === "object") read = parsed as Record<string, unknown>;
  } catch {
    read = {};
  }
  const person = Object.fromEntries(READ_PERSON_FIELDS.map((field) => [field, text(form, field)]));
  const saved = await savePerson({
    person: { ...person, email: text(form, "email"), phone: text(form, "phone") } as never,
    read: read as never,
  });
  if (!saved.ok) {
    const fields = Object.keys("fields" in saved && saved.fields ? saved.fields : {}).map((path) =>
      path.replace(/^person\./u, ""),
    );
    return { code: saved.code, fields };
  }
  revalidatePath("/pessoas");
  redirect(`/pessoas/${saved.data.id}?cadastro=${saved.data.known ? "existente" : "novo"}`);
}

export interface MarketingState {
  code: string | null;
  done: boolean;
}

/** The person's word about marketing: none, with how they said it, or wanted again. */
export async function setMarketingAction(_previous: MarketingState, form: FormData): Promise<MarketingState> {
  const off = text(form, "off") === "1";
  const how = text(form, "how");
  const set = await setPersonMarketing({
    person: text(form, "person"),
    off,
    how: off ? ((how || null) as "phone" | "message" | "in_person" | null) : null,
  });
  if (!set.ok) return { code: set.code, done: false };
  revalidatePath(`/pessoas/${text(form, "person")}`);
  return { code: null, done: true };
}

/** A person's data erased at their request (parity CA-098; D10). */
export async function erasePersonAction(person: string): Promise<{ code: string | null }> {
  const done = await erasePerson({ person });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/pessoas/${person}`);
  return { code: null };
}
