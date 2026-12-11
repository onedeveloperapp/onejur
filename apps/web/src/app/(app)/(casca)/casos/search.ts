// The search of the case list (parity CA-081): what is searched (a name, a CPF) never goes in the address, where it
// would reach the logs and the history. The form posts it, it is kept in a short cookie of /casos alone, and the address
// carries only the mark that a search is on.
export const SEARCH_COOKIE = "onejur-casos-busca";
export const SEARCH_MARK = "1";
export const SEARCH_MAX = 80;
export const SEARCH_SECONDS = 30 * 60;
