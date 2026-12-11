// The search of the people list (parity CA-092): what is searched (a name, a CPF, a phone) never goes in the address,
// where it would reach the logs and the history. The form posts it, it is kept in a short cookie of /pessoas alone,
// and the address carries only the mark that a search is on.
export const PEOPLE_SEARCH_COOKIE = "onejur-pessoas-busca";
export const PEOPLE_SEARCH_MARK = "1";
export const PEOPLE_SEARCH_MAX = 80;
export const PEOPLE_SEARCH_SECONDS = 30 * 60;
