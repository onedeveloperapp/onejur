// How the firm is called in a sentence (docs/PLANO.md F4, the rule of the firm's name): the words around a firm's name
// say "escritório" before it ("o assistente virtual do escritório {firm}"), and a firm whose own name starts with
// "Escritório" would read "do escritório Escritório Prado". One rule, applied to every text filled from a catalog:
// the word that repeats the name's own first word goes, and the name stays as the firm wrote it.

const REPEATED = /\b(escrit[óo]rio)\s+(escrit[óo]rio)(?=\s|$|[.,;:])/giu;

/** A filled text with the firm's name read once: "do escritório Escritório Prado" becomes "do Escritório Prado". */
export function firmInSentence(text: string): string {
  return text.replace(REPEATED, (_match, _said: string, own: string) => own);
}
