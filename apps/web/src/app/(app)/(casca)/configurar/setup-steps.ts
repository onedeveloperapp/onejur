// The steps of each setup, in order (parity ID-027, TB-110): the page and the island read this one list. Kept apart
// from the island, since a value a server component imports from a client module arrives as a reference, not as the
// list.
export type SetupStepKey =
  "seguranca" | "voce" | "escritorio" | "operacao" | "equipe" | "protocolo" | "perfil" | "roteiros";

export const SETUP_KEYS: Record<"firm" | "person", readonly SetupStepKey[]> = {
  firm: ["seguranca", "voce", "escritorio", "operacao", "equipe", "protocolo", "perfil", "roteiros"],
  person: ["seguranca", "voce", "protocolo"],
};

/** The steps a setup shows: "Como você protocola" in a person's own only for a partner or a lawyer. */
export function setupKeys(kind: "firm" | "person", lawyer: boolean): readonly SetupStepKey[] {
  return kind === "person" && !lawyer ? SETUP_KEYS.person.filter((key) => key !== "protocolo") : SETUP_KEYS[kind];
}
