// The search of the publications by the lawsuit's number (ONE's /publicacoes; the product rule "a search for a person
// travels in the request, never in the address"): a number typed never goes in the address, where it would reach the
// logs, the history and a Referer. The form posts it, it is kept in a short cookie of /publicacoes alone, and the
// address carries only the mark that a search is on. As the case list's search (casos/search.ts).
export const SEARCH_COOKIE = "onejur-publicacoes-busca";
export const SEARCH_MARK = "1";
/** The digits of a lawsuit's number: twenty, and a search from seven. */
export const SEARCH_MAX = 20;
export const SEARCH_LEAST = 7;
export const SEARCH_SECONDS = 30 * 60;
