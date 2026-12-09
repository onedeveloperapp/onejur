/**
 * The product's identity, in one place (docs/PLANO.md 2; E16). Every text a person reads writes the name as {brand},
 * replaced here, so a change of name is a change of this value and never of the texts. The name is Onejuri, in this
 * spelling, the user's definitive choice of 2026-12-08. The phrase is provisional until the owner's D12; the art
 * comes with F8.
 */
export const BRAND = {
  name: "Onejuri",
  tagline: "A automação com IA do escritório de contencioso de massa.",
  description:
    "Do primeiro contato ao protocolo, o {brand} leva cada caso com IA, e o escritório escolhe o que uma pessoa revisa.",
} as const;

/** A catalog's text with the product's name in place of {brand}. */
export function withBrand(text: string): string {
  return text.split("{brand}").join(BRAND.name);
}
