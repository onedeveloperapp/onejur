// The search of the conversations (parity AT-048): what is searched (a name, a number, words of a message) never goes in
// the address, where it would reach the logs and the history. The form posts it, it is kept in a short cookie of
// /atendimento alone, and the address carries only the mark that a search is on.
export const INBOX_SEARCH_COOKIE = "onejur-atendimento-busca";
export const INBOX_SEARCH_MARK = "1";
export const INBOX_SEARCH_MAX = 80;
export const INBOX_SEARCH_SECONDS = 30 * 60;
