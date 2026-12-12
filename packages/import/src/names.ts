/**
 * A person's name as a spreadsheet and the firm's record may write it: its
 * letters without their marks, its words without the particles, so that two
 * ways of writing one person's name are told for one. Pure.
 */

/** The letters written without their marks, and what is written for each. */
export const SLUG_FROM = "áàâãäåāăąçćčĉċďđéèêëēĕėęěğĝġģíìîïĩīĭįıĺľłļñńňņóòôõöøōŏőŕřšśşŝťţúùûüũūŭůűųýÿŷžźż";
export const SLUG_TO = "aaaaaaaaacccccddeeeeeeeeeggggiiiiiiiiillllnnnnooooooooorrssssttuuuuuuuuuuyyyzzz";

const LETTER = new Map([...SLUG_FROM].map((letter, index) => [letter, SLUG_TO[index]]));

/** Words of a name that are no part of who a person is. */
const PARTICLES = new Set(["da", "de", "do", "das", "dos", "e"]);

/** An apostrophe joins what it separates: "D'Ávila" is one word. */
const APOSTROPHES = /['’‘`´]/g;

/** The words of a name, cut at anything that is no letter or digit, with no particles. */
export function nameWords(name: string): string[] {
  const slug = [...name.replace(APOSTROPHES, "").toLowerCase()]
    .map((letter) => LETTER.get(letter) ?? letter)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.split("-").filter((word) => word !== "" && !PARTICLES.has(word));
}

/**
 * Whether two ways of writing a name are one person's, as a spreadsheet and the firm's record may write it:
 * the same first name (or its initial), and every word of the shorter one in the longer one (an initial for
 * a word), with no accents, no case and no particles. "Maria Teste" is "MARIA TESTE DA SILVA"; "Pedro
 * Teste" is not "Maria Teste".
 */
export function namesMatch(first: string, second: string): boolean {
  const a = nameWords(first);
  const b = nameWords(second);
  if (a.length === 0 || b.length === 0) return false;
  const same = (one: string, other: string) =>
    one === other || (one.length === 1 && other.startsWith(one)) || (other.length === 1 && one.startsWith(other));
  if (!same(a[0]!, b[0]!)) return false;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.every((word) => longer.some((other) => same(word, other)));
}
