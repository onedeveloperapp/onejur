// The search of the entries (FI-008): what is searched (who, what, a case's number) never goes in the address, where it
// would reach the logs and the history. The form posts it, it is kept in a short cookie of /financeiro/lancamentos
// alone, and the address carries only the mark that a search is on.
export const ENTRIES_SEARCH_COOKIE = "onejur-lancamentos-busca";
export const ENTRIES_SEARCH_MARK = "1";
export const ENTRIES_SEARCH_MAX = 80;
export const ENTRIES_SEARCH_SECONDS = 30 * 60;
