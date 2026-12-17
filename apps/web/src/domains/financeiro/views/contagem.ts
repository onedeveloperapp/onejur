// A count's words, its singular and its plural (the product rule "each count says its singular"; the review of
// 2026-12-17, financeiro-14): the server hands an island both, still holding {count}, and the island picks by the number
// before it fills them. Never "1 linhas lidas".

export interface CountWords {
  one: string;
  other: string;
}

/** The words of a count, by the number. */
export function byCount(words: CountWords, count: number): string {
  return count === 1 ? words.one : words.other;
}
