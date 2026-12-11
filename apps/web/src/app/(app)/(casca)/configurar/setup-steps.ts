// The steps of each setup, in order (parity ID-027): the page and the island read this one list. Kept apart from the
// island, since a value a server component imports from a client module arrives as a reference, not as the list.
export type SetupStepKey = "seguranca" | "voce" | "escritorio" | "operacao" | "equipe" | "perfil" | "roteiros";

export const SETUP_KEYS: Record<"firm" | "person", readonly SetupStepKey[]> = {
  firm: ["seguranca", "voce", "escritorio", "operacao", "equipe", "perfil", "roteiros"],
  person: ["seguranca", "voce"],
};
