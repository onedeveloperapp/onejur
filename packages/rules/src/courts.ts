/**
 * The courts a case of any area goes to (0368): the justice of each court (the state's, the labour or the federal
 * one, `courts.justice` of 0275), the kinds of proceeding each takes, the states a court serves, and the justice an
 * area of the law goes to first.
 *
 * - A labour court has no small-claims court of its own: a labour lawsuit runs in the common procedure of a Vara do
 *   Trabalho (CLT, art. 763 ff.; its summary rite, art. 852-A, is a rite of the same court, never another court).
 * - The federal small-claims courts (Lei 10.259/2001) and the state's (Lei 9.099/1995) sit beside each one's common
 *   courts.
 * - A regional court (a TRT, a TRF) serves every state of its region; a state's court serves its state.
 * - Social security goes to the federal courts, the INSS being a federal autarchy (Constituição, art. 109, I), and
 *   labour to the labour courts (art. 114). Every other area goes to the state's courts first. A firm may still plan
 *   a lawsuit at any court: this says which comes first, never which is allowed.
 *
 * Pure.
 */

import type { ProceedingKind } from "./processo.ts";

export const COURTS_RULE_VERSION = "tribunais-v1";

import { JUSTICES, type Justice } from "./deadlines.ts";

export { JUSTICES, type Justice };

export const isJustice = (value: unknown): value is Justice => (JUSTICES as readonly unknown[]).includes(value);

/** The kinds of proceeding a court of a justice takes. */
export function kindsOfCourt(justice: Justice | null | undefined): readonly ProceedingKind[] {
  return justice === "trabalho" ? ["comum"] : ["juizado", "comum"];
}

/** Whether a court takes a kind of proceeding. */
export const courtTakesKind = (justice: Justice | null | undefined, kind: ProceedingKind): boolean =>
  kindsOfCourt(justice).includes(kind);

/** The states a court serves: a regional court's region, or a state's court's one state. */
export function statesOfCourt(court: { uf: string | null; ufs?: readonly string[] | null }): string[] {
  const states = new Set<string>(court.ufs ?? []);
  if (court.uf) states.add(court.uf);
  return [...states];
}

/** Whether a court serves a state. */
export const courtServes = (court: { uf: string | null; ufs?: readonly string[] | null }, uf: string): boolean =>
  statesOfCourt(court).includes(uf);

/** The justice a lawsuit of an area of the law goes to first, by the area's key (`law_areas`, 0256). */
export function justiceOfArea(area: string | null | undefined): Justice {
  if (area === "trabalhista") return "trabalho";
  if (area === "previdenciario") return "federal";
  return "estadual";
}

/** A court as the proposal reads it: its acronym, its justice and the states it serves. */
export type CourtForProposal = {
  acronym: string;
  justice: Justice | null;
  uf: string | null;
  ufs?: readonly string[] | null;
};

/** The lawsuit OneJur proposes for a case of an area, for a lawyer to confirm (0370). */
export type AreaLawsuitProposal = {
  court: string;
  kind: ProceedingKind;
  basis: "domicile" | "event_place";
  city: string | null;
  reason: string | null;
};

/** Why the work of a labour lawsuit goes where the work was done (CLT, art. 651), as the forum's reason. */
export const LABOUR_FORUM_REASON = "Onde o trabalho foi prestado (CLT, art. 651)";

/**
 * The one lawsuit of a case of an area (0370, the owner's canvas of 2026-12-06): at the court of the area's justice
 * that serves the state; a labour lawsuit where the work was done when the account says it (CLT, art. 651), else at
 * the client's domicile; the kind the court takes, the small-claims court for a consumer's and a social security's
 * lawsuit (the federal one), the common procedure otherwise. Null when the state is unknown or no court serves it.
 */
export function proposeAreaLawsuit(input: {
  area: string | null | undefined;
  home: { city: string | null; uf: string | null } | null;
  facts: { city: string | null; uf: string | null } | null;
  courts: readonly CourtForProposal[];
}): AreaLawsuitProposal | null {
  const justice = justiceOfArea(input.area);
  const atFacts = justice === "trabalho" && Boolean(input.facts?.city && input.facts?.uf);
  const place = atFacts ? input.facts : input.home;
  if (!place?.uf) return null;
  const court = input.courts.find(
    (candidate) => (candidate.justice ?? "estadual") === justice && courtServes(candidate, place.uf!),
  );
  if (!court) return null;
  const kinds = kindsOfCourt(justice);
  const kind: ProceedingKind =
    justice === "trabalho" ? "comum" : input.area === "consumidor" || justice === "federal" ? "juizado" : "comum";
  return {
    court: court.acronym,
    kind: kinds.includes(kind) ? kind : kinds[0]!,
    basis: atFacts ? "event_place" : "domicile",
    city: place.city ?? null,
    reason: atFacts ? LABOUR_FORUM_REASON : null,
  };
}
