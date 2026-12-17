"use server";

// The search of an operator's list, posted (see search.ts): kept in a cookie of that console, the address carrying only
// the mark and what the list keeps there (its filter, its tab, the one firm of a trail). Every value is checked as if a
// stranger sent it; the console's own read refuses whoever is not an operator.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  CONSOLE_SEARCHES,
  CONSOLE_SEARCH_MARK,
  CONSOLE_SEARCH_MAX,
  CONSOLE_SEARCH_SECONDS,
  consoleSearchCookie,
  consoleSearchPath,
  type ConsoleSearch,
} from "./search.ts";

const FILTER = /^[a-z_]{1,30}$/u;
const TAB = /^(?:feito|entradas)$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

export async function searchConsoleAction(form: FormData): Promise<void> {
  const list = text(form, "console");
  if (!(CONSOLE_SEARCHES as readonly string[]).includes(list)) redirect("/admin");
  const which = list as ConsoleSearch;
  const store = await cookies();
  const query = text(form, "busca").trim().slice(0, CONSOLE_SEARCH_MAX);
  const next = new URLSearchParams();
  const filter = text(form, "filtro");
  if (FILTER.test(filter)) next.set("filtro", filter);
  const tab = text(form, "aba");
  if (TAB.test(tab)) next.set("aba", tab);
  const firm = text(form, "escritorio");
  if (UUID.test(firm)) next.set("escritorio", firm);
  const path = consoleSearchPath(which);
  if (query) {
    store.set(consoleSearchCookie(which), query, {
      path,
      maxAge: CONSOLE_SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", CONSOLE_SEARCH_MARK);
  } else {
    store.delete({ name: consoleSearchCookie(which), path });
  }
  const address = next.toString();
  redirect(address ? `${path}?${address}` : path);
}
