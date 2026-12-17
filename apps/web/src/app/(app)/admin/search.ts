// The search of the operator's lists (the firms, the accounts with no firm, the trails): what is searched (a name, an
// e-mail, an address) never goes in the address, where it would reach the access logs, the history and a copied link.
// The form posts it, it is kept in a short cookie of that console alone, and the address carries only the mark that a
// search is on. The same way as the lists of the firm's own pages (/casos, /pessoas).
import { cookies } from "next/headers";

export const CONSOLE_SEARCHES = ["escritorios", "contas", "auditoria"] as const;
export type ConsoleSearch = (typeof CONSOLE_SEARCHES)[number];

export const CONSOLE_SEARCH_MARK = "1";
export const CONSOLE_SEARCH_MAX = 120;
export const CONSOLE_SEARCH_SECONDS = 30 * 60;

export const consoleSearchCookie = (list: ConsoleSearch) => `onejur-admin-${list}-busca`;
export const consoleSearchPath = (list: ConsoleSearch) => `/admin/${list}`;

/** What the operator searched in this console, when the address says a search is on; "" otherwise. */
export async function consoleSearch(list: ConsoleSearch, mark: string | undefined): Promise<string> {
  if (mark !== CONSOLE_SEARCH_MARK) return "";
  const kept = (await cookies()).get(consoleSearchCookie(list))?.value ?? "";
  return kept.trim().slice(0, CONSOLE_SEARCH_MAX);
}
