// What the home's "Deixe o escritório pronto" counts and leaves out (parity ID-028; the product rules that OneJur's
// work is never the person's task, and that a screen says each thing once). Pure, shared by the card and the list of
// what waits beside it.
import type { FirmSetupStep, SetupFacts } from "../../../../domains/identidade/index.ts";

export const STEPS: readonly FirmSetupStep[] = [
  "assina",
  "escritorio",
  "operacao",
  "equipe",
  "protocolo",
  "perfil",
  "roteiros",
  "assinatura",
  "canais",
];

/** The kinds of attention the card already shows, left out of the list beside it so nothing is said twice. */
export const READY_KINDS: readonly string[] = [
  "core.setup_signer",
  "core.setup_office",
  "core.setup_operation",
  "core.setup_team",
  "core.setup_filing",
  "core.setup_personality",
  "core.setup_area_scripts",
  "core.setup_signature",
  "core.setup_channel",
];

type Facts = Pick<SetupFacts, "done" | "profile_state" | "scripts_state">;

/** Whether a step not done is, for now, OneJur's work (it writes, or waits to write) and not the firm's. */
export function oneJursNow(step: FirmSetupStep, facts: Facts): boolean {
  if (facts.done[step]) return false;
  if (step === "perfil") return facts.profile_state === "writing" || facts.profile_state === "waits_operation";
  if (step === "roteiros") {
    return (
      facts.scripts_state === "writing" || facts.scripts_state === "waits_profile" || facts.scripts_state === "none"
    );
  }
  return false;
}

/** The steps the firm itself owes or did: the card's "x de y" and its bar count these alone. */
export function firmSteps(facts: Facts): FirmSetupStep[] {
  return STEPS.filter((step) => !oneJursNow(step, facts));
}

/** Whether the card has anything to say: a step not done yet, the firm's or OneJur's. */
export function readyShows(facts: Facts): boolean {
  return STEPS.some((step) => !facts.done[step]);
}

/** Where each owed step is answered: who signs in the person's own step when they advocate, else in the team's. */
export function placeOf(step: FirmSetupStep, lawyer: boolean): string {
  if (step === "assina") return lawyer ? "/configurar?passo=voce" : "/configurar?passo=equipe";
  return `/configurar?passo=${step}`;
}

/**
 * What the list beside the card leaves out while the card is on the screen: the card's own kinds, and a person's line
 * that leads where an owed step of the card already leads (a lawyer's registration and WhatsApp are asked in their own
 * step, "Você", which the card's "who signs" opens for them), or that waits on an owed step of the firm first (how the
 * person files waits for the ways the firm allows).
 */
export function leftOutBeside(facts: Facts, lawyer: boolean): string[] {
  const out = [...READY_KINDS];
  if (!facts.done.assina && placeOf("assina", lawyer) === "/configurar?passo=voce") {
    out.push("core.my_bar", "core.my_whatsapp");
  }
  if (!facts.done.protocolo) out.push("core.my_filing");
  return out;
}
