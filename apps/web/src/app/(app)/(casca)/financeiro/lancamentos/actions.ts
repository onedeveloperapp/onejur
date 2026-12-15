"use server";

// The entries' filter (FI-008): what is searched kept in a cookie of this page, never in the address.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ENTRY_VIEWS } from "../../../../../domains/financeiro/index.ts";
import { ENTRIES_SEARCH_COOKIE, ENTRIES_SEARCH_MARK, ENTRIES_SEARCH_MAX, ENTRIES_SEARCH_SECONDS } from "./search.ts";

const PATH = "/financeiro/lancamentos";

export async function searchEntriesAction(form: FormData): Promise<void> {
  const store = await cookies();
  const raw = form.get("busca");
  const query = (typeof raw === "string" ? raw : "").trim().slice(0, ENTRIES_SEARCH_MAX);
  const next = new URLSearchParams();
  const view = form.get("ver");
  if (typeof view === "string" && (ENTRY_VIEWS as readonly string[]).includes(view) && view !== "todos") {
    next.set("ver", view);
  }
  if (query) {
    store.set(ENTRIES_SEARCH_COOKIE, query, {
      path: PATH,
      maxAge: ENTRIES_SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", ENTRIES_SEARCH_MARK);
  } else {
    store.delete({ name: ENTRIES_SEARCH_COOKIE, path: PATH });
  }
  const address = next.toString();
  redirect(address ? `${PATH}?${address}` : PATH);
}
