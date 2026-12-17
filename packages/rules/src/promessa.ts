/**
 * Whether a text OneJur says to a client in the firm's name promises a result, a value or a time (the bar's rules on
 * advertising, Provimento 205/2021, art. 6º; the rules for everybody of the firm's profile and scripts), and the words
 * that do, so a screen names the very text and words to change. It reads one sentence at a time: a sentence that asks
 * (a client's doubt the firm's answer quotes, "É causa ganha?") promises nothing, nor a promise denied before it in its
 * clause ("não garantimos", "ninguém pode garantir", "nenhuma causa é ganha"); a clause ends at a sentence's end and at
 * "mas" and its kin, so "não garantimos o prazo, mas garantimos o resultado" still promises. Only the phrases of a
 * promise count, never a word that merely shares their root ("garantia de emprego", "você vai receber o link", "100%
 * online"). The database says it again with the same patterns, sentence by sentence (private.promise_in), and a seam
 * test runs both over the same cases.
 */

/** The phrases of a promise, over a text in lower case with no accents. */
export const PROMISE_PATTERNS: readonly string[] = [
  "\\bgarant(?:o|imos)\\b",
  "\\b(?:pode|podemos|posso|vamos|vou|consigo|conseguimos|consegue|conseguem) garantir\\b",
  "\\bgarantia (?:de|do|da) (?:ganho|ganhar|resultado|sucesso|vitoria|indenizacao|exito|aprovacao|valor|prazo)\\b",
  "\\b(?:resultado|ganho|sucesso|vitoria|indenizacao|exito|aprovacao|valor) (?:e |esta |fica )?garantid[oa]s?\\b",
  "\\bcausa ganha\\b",
  "\\b(?:ganho|resultado|sucesso|exito) (?:e |esta |fica )?certo\\b",
  "\\b(?:vitoria|indenizacao) (?:e |esta |fica )?certa\\b",
  "\\brisco zero\\b",
  "\\bsem (?:nenhum )?risco\\b",
  "\\b(?:com certeza|certamente|com toda certeza|sem duvida) (?:voce |o senhor |a senhora |o cliente )?(?:vai|ira|vao|irao) (?:ganhar|receber|conseguir|ser indenizad[oa])\\b",
  "\\b(?:voce|o senhor|a senhora|o cliente) (?:vai|ira) (?:ganhar|ser indenizad[oa])\\b",
  "\\bvai ganhar (?:a causa|o processo|a acao)\\b",
  "\\b(?:vai|ira|vao|irao) receber (?:r\\$|ate r\\$|[0-9]|uma indenizacao|a indenizacao|o valor da|os valores|o dinheiro)",
  "\\b100 ?% (?:garantido|certo|de sucesso|de exito|de chance|de aprovacao|de ganho)",
  "\\b(?:sucesso|exito|chance|aprovacao) de 100 ?%",
  "\\b(?:o processo|a acao|a causa) (?:termina|acaba|sai|fica pronto|e resolvid[oa]) em (?:ate )?[0-9]",
  "\\b(?:recebe|receber|ganha|ganhar) em (?:ate )?[0-9]+ (?:dias|semanas|meses)\\b",
];

/** A word that denies what follows it in its clause. */
export const PROMISE_DENIAL = "\\b(?:nao|nunca|nenhum|nenhuma|ninguem|nem|jamais|impossivel)\\b";

/** Where a clause ends inside a sentence: a turn that may say the opposite of what came before. */
export const PROMISE_TURN = "\\b(?:mas|porem|contudo|entretanto|todavia|no entanto)\\b";

const PATTERNS = PROMISE_PATTERNS.map((pattern) => new RegExp(pattern));
const DENIAL = new RegExp(PROMISE_DENIAL);
const TURN = new RegExp(PROMISE_TURN, "g");
const SENTENCE = /[^.?!;\n]+[.?!;\n]?/g;

/** The text in lower case with no accents, one unit for each of the text's, so a place in one is a place in the other. */
function plainOf(text: string): string {
  let out = "";
  for (const unit of text.split("")) {
    const base = unit.normalize("NFD")[0] ?? unit;
    const lower = base.toLowerCase();
    out += lower.length === 1 ? lower : base;
  }
  return out;
}

/** The words of the text that promise a result, a value or a time, as the text writes them; null when none does. */
export function promiseIn(text: string): string | null {
  const whole = text.normalize("NFC");
  for (const sentence of whole.matchAll(SENTENCE)) {
    if (sentence[0].trim().endsWith("?")) continue;
    const plain = plainOf(sentence[0]);
    const starts = [0, ...[...plain.matchAll(TURN)].map((turn) => (turn.index ?? 0) + turn[0].length)];
    const ends = [...[...plain.matchAll(TURN)].map((turn) => turn.index ?? 0), plain.length];
    for (const [n, start] of starts.entries()) {
      const clause = plain.slice(start, ends[n]);
      for (const pattern of PATTERNS) {
        const found = pattern.exec(clause);
        if (!found) continue;
        if (DENIAL.test(clause.slice(0, found.index))) continue;
        const at = (sentence.index ?? 0) + start + found.index;
        return whole.slice(at, at + found[0].length);
      }
    }
  }
  return null;
}

/** A text of a record that promises, by its place in the record ("duvidas", "tipos.0.nome"), with its words. */
export interface PromiseFound {
  place: string;
  words: string;
}

/**
 * Every text of a record that promises, by its place: each string of it, walked in order, but those under a key the
 * caller leaves out (what the firm wants avoided names the very promises it forbids).
 */
export function promisesIn(record: unknown, skip: readonly string[] = []): PromiseFound[] {
  const found: PromiseFound[] = [];
  const walk = (value: unknown, place: string) => {
    if (typeof value === "string") {
      const words = promiseIn(value);
      if (words) found.push({ place, words });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, place ? `${place}.${index}` : String(index)));
      return;
    }
    if (typeof value === "object" && value !== null) {
      for (const [key, item] of Object.entries(value)) {
        if (!place && skip.includes(key)) continue;
        walk(item, place ? `${place}.${key}` : key);
      }
    }
  };
  walk(record, "");
  return found;
}
