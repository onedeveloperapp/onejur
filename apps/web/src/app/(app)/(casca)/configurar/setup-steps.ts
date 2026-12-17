// The steps of each setup, in order (parity ID-027, TB-110): the page and the island read this one list. Kept apart
// from the island, since a value a server component imports from a client module arrives as a reference, not as the
// list.
export type SetupStepKey =
  | "seguranca"
  | "voce"
  | "escritorio"
  | "operacao"
  | "equipe"
  | "protocolo"
  | "perfil"
  | "roteiros"
  | "assinatura"
  | "canais";

export const SETUP_KEYS: Record<"firm" | "person", readonly SetupStepKey[]> = {
  // How the client signs, then the channel last (the owner, 2026-11-20): the cases arrive by it once all is ready.
  firm: [
    "seguranca",
    "voce",
    "escritorio",
    "operacao",
    "equipe",
    "protocolo",
    "perfil",
    "roteiros",
    "assinatura",
    "canais",
  ],
  person: ["seguranca", "voce", "protocolo"],
};

/** The steps a setup shows: "Como você protocola" in a person's own only for a partner or a lawyer. */
export function setupKeys(kind: "firm" | "person", lawyer: boolean): readonly SetupStepKey[] {
  return kind === "person" && !lawyer ? SETUP_KEYS.person.filter((key) => key !== "protocolo") : SETUP_KEYS[kind];
}
