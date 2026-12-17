/**
 * An answer of OneJur's AI to a client, by the rules of writing (CLAUDE.md, rule 14, in Brazilian Portuguese): a dash
 * becomes a comma, an exclamation mark a full stop, an emoji goes (with its skin tone, a flag, a keycap) and so
 * does the space it leaves before a mark, spaces are single, and the answer fits a ceiling of characters, cut at the
 * ceiling with a full stop. Empty when nothing is left: the caller then sends nothing and calls a person. The check against the bar's rules on advertising is apart (`./publicity`), on the cleaned text.
 */
export const REPLY_MOST = 700;

/**
 * The first mark of a text that the rules of writing refuse (a dash, an exclamation mark, an emoji), or null: what a
 * field a person writes for the clients says before it sends, the database refusing the same marks again.
 */
export function markIn(text: string): string | null {
  return /[–—!]|\p{Extended_Pictographic}|\p{Regional_Indicator}/u.exec(text)?.[0] ?? null;
}

export function cleanReply(text: unknown, most: number = REPLY_MOST): string | null {
  const cleaned = String(text ?? "")
    .replace(/\s*[\u2013\u2014]\s*/g, ", ")
    .replace(/!+/g, ".")
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u{FE0F}|\u{200D}|\u{20E3}/gu, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([.,;:?])/g, "$1")
    .replace(/ *\n */g, "\n")
    .replace(/\.{2,}/g, ".")
    .trim();
  if (!cleaned) return null;
  return cleaned.length > most ? `${cleaned.slice(0, most - 1).trimEnd()}.` : cleaned;
}
