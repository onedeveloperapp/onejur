// The search of the bills (FI-029): what is searched (who, what, a case's number) never goes in the address, where it
// would reach the logs and the history. The form posts it, it is kept in a short cookie of /financeiro/contas alone,
// and the address carries only the mark that a search is on.
export const BILLS_SEARCH_COOKIE = "onejur-contas-busca";
export const BILLS_SEARCH_MARK = "1";
export const BILLS_SEARCH_MAX = 80;
export const BILLS_SEARCH_SECONDS = 30 * 60;
