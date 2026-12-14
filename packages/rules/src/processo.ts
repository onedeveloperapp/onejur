/**
 * The lawsuit a case becomes, planned before its piece is written (parity TB-016; docs/PLANO.md F6, PROC1; the owner
 * of ONE, 2026-10-14: automation first). Pure: no I/O, no clock; the day is handed in.
 *
 * - The forum is the claimant's domicile by default (the consumer sues at home: Código de Defesa do Consumidor, art.
 *   101, I; Lei 9.099/1995, art. 4, III). Another forum needs a reason the firm records; where a module knows the places
 *   linked to the facts (the airports of a trip), it must be one of them.
 * - Which court: the state court of the forum's state; which comarca: the court's own table, by the city (nothing is
 *   guessed: a city the table does not list leaves the comarca to be checked).
 * - Which kind: a minor cannot be a party in the small-claims court (art. 8), whose ceiling (forty minimum wages,
 *   art. 3, I) is counted for each claimant; a family with a minor goes to the civil court together (the owner of ONE,
 *   2026-10-14), split only by a lawyer's recorded choice.
 * - Who asks for priority: a claimant of sixty or more (Estatuto da Pessoa Idosa, art. 71; CPC, art. 1.048, I).
 */

import { signersForState } from "./state-count.ts";

export const LAWSUIT_PLAN_RULE = "processo-planejado-v1";
export const FORUM_RULE_VERSION = "foro-v2";
export const PROCEEDINGS_RULE_VERSION = "tipo-de-processo-v2";

/** How short a recorded reason for another forum may be. */
export const FORUM_REASON_MIN = 8;

/** The age from which a claimant asks for priority. */
export const PRIORITY_AGE = 60;

/** The age from which the priority among the elderly is special (Estatuto da Pessoa Idosa, art. 71, § 5º). */
export const SPECIAL_PRIORITY_AGE = 80;

// ---------- People ----------

export const readDay = (value: string | null | undefined): { year: number; month: number; day: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/u.exec(value ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? { year, month, day } : null;
};

/** Full years of age on a day; null when either day is not a day or the person was not born yet. */
export function ageOn(birthDate: string | null | undefined, onDate: string | null | undefined): number | null {
  const birth = readDay(birthDate);
  const on = readDay(onDate);
  if (!birth || !on) return null;
  let age = on.year - birth.year;
  if (on.month < birth.month || (on.month === birth.month && on.day < birth.day)) age -= 1;
  return age >= 0 ? age : null;
}

/** Under 18 on the day; null when it cannot be said. */
export function isMinorOn(birthDate: string | null | undefined, onDate: string | null | undefined): boolean | null {
  const age = ageOn(birthDate, onDate);
  return age === null ? null : age < 18;
}

// ---------- The forum ----------

export type ForumBasis = "domicile" | "event_place" | "defendant_seat" | "other";
export type Place = { city: string; uf: string };

export type ForumInput = {
  basis: ForumBasis;
  /** The domicile of the claimant the lawsuit is for (for a minor, of who answers for them). */
  domicile: Place | null;
  /** The forum chosen, when it is not the domicile. */
  chosen: Place | null;
  /** The places a module links to the facts (a trip's airports); null when no module says, and only a reason is asked. */
  linked: Place[] | null;
  reason: string | null;
};

export type ForumDecision =
  | { ok: true; basis: ForumBasis; place: Place; rule: typeof FORUM_RULE_VERSION }
  | {
      ok: false;
      code: "domicile_unknown" | "place_unknown" | "not_linked" | "reason_required";
      rule: typeof FORUM_RULE_VERSION;
    };

/** A city as it is compared: no accents, lower case, single spaces. */
export function cityKey(city: string): string {
  return city
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();
}

export const samePlace = (left: Place, right: Place): boolean =>
  left.uf.trim().toUpperCase() === right.uf.trim().toUpperCase() && cityKey(left.city) === cityKey(right.city);

const isPlace = (place: Place | null): place is Place =>
  place !== null && cityKey(place.city) !== "" && /^[A-Z]{2}$/u.test(place.uf.trim().toUpperCase());

const placeOf = (place: Place): Place => ({ city: place.city.trim(), uf: place.uf.trim().toUpperCase() });

export function decideForum(input: ForumInput): ForumDecision {
  const rule = FORUM_RULE_VERSION;
  if (input.basis === "domicile") {
    return isPlace(input.domicile)
      ? { ok: true, basis: "domicile", place: placeOf(input.domicile), rule }
      : { ok: false, code: "domicile_unknown", rule };
  }
  if (!isPlace(input.chosen)) return { ok: false, code: "place_unknown", rule };
  const chosen = input.chosen;
  if (input.linked && !input.linked.some((place) => samePlace(place, chosen))) {
    return { ok: false, code: "not_linked", rule };
  }
  if ((input.reason ?? "").trim().length < FORUM_REASON_MIN) return { ok: false, code: "reason_required", rule };
  return { ok: true, basis: input.basis, place: placeOf(chosen), rule };
}

/** A neighbourhood of a comarca and the place of the court that takes its residents' lawsuits, as the court writes them. */
export type ForumArea = { district: string; forum: string };

const DISTRICT_WORDS: [RegExp, string][] = [
  [/^jd\b/u, "jardim"],
  [/^pq\b/u, "parque"],
  [/^vl\b/u, "vila"],
  [/^sta\b/u, "santa"],
  [/^sto\b/u, "santo"],
  [/^s\b/u, "sao"],
  [/^n sra\b|^nsa sra\b|^ns\b/u, "nossa senhora"],
  [/^cid\b/u, "cidade"],
  [/^ilha do gov\b/u, "ilha do governador"],
];

/** A neighbourhood as it is compared: as a city is, its short first word spelled out. */
export function districtKey(district: string): string {
  let key = cityKey(district);
  for (const [short, long] of DISTRICT_WORDS) key = key.replace(short, long);
  return key.replace(/\s+/gu, " ").trim();
}

/** The court's place inside the comarca by the resident's neighbourhood; null when not listed or listed twice. */
export function forumOfDistrict(areas: readonly ForumArea[], district: string | null | undefined): string | null {
  const key = districtKey(district ?? "");
  if (!key) return null;
  const places = new Set(areas.filter((area) => districtKey(area.district) === key).map((area) => area.forum));
  return places.size === 1 ? [...places][0]! : null;
}

// ---------- The kind of lawsuit ----------

export type ProceedingKind = "juizado" | "comum";
export type FamilyChoice = "together" | "split";

export type PlannedClaimant = {
  partyId: string;
  minor: boolean;
  /** What is asked for this claimant, in centavos; null when no value is asked, and the judge defines it. */
  claimCents: number | null;
};

export type ClaimantReason = "adult" | "minor" | "above_ceiling" | "with_family";

export type PlannedProceeding = {
  kind: ProceedingKind;
  partyIds: string[];
  reasons: Record<string, ClaimantReason>;
};

export type FamilyPlan = "single" | "together" | "split";

export type ProceedingsPlan = {
  proceedings: PlannedProceeding[];
  /** The adults who ask no value and whose court would depend on it: placed in the small-claims court. */
  claimUnknown: string[];
  family: FamilyPlan;
  ceilingCents: number;
  rule: typeof PROCEEDINGS_RULE_VERSION;
};

export function smallClaimsCeilingCents(minimumWageCents: number, ceilingInMinimumWages: number): number {
  return Math.round(minimumWageCents * ceilingInMinimumWages);
}

const boundBy = (claimant: PlannedClaimant, ceilingCents: number): "minor" | "above_ceiling" | null =>
  claimant.minor
    ? "minor"
    : claimant.claimCents !== null && claimant.claimCents > ceilingCents
      ? "above_ceiling"
      : null;

export function planProceedings(input: {
  claimants: PlannedClaimant[];
  ceilingCents: number;
  familyChoice?: FamilyChoice;
}): ProceedingsPlan {
  const juizado: PlannedProceeding = { kind: "juizado", partyIds: [], reasons: {} };
  const comum: PlannedProceeding = { kind: "comum", partyIds: [], reasons: {} };
  // Only a minor takes the family along: an adult above the ceiling goes to the civil court alone.
  const minors = input.claimants.filter((claimant) => claimant.minor);
  const free = input.claimants.filter((claimant) => boundBy(claimant, input.ceilingCents) === null);
  const choosing = minors.length > 0 && free.length > 0;
  const together = choosing && input.familyChoice !== "split";
  const claimUnknown: string[] = [];
  for (const claimant of input.claimants) {
    const bind = boundBy(claimant, input.ceilingCents);
    if (bind) {
      comum.partyIds.push(claimant.partyId);
      comum.reasons[claimant.partyId] = bind;
    } else if (together) {
      comum.partyIds.push(claimant.partyId);
      comum.reasons[claimant.partyId] = "with_family";
    } else {
      if (claimant.claimCents === null) claimUnknown.push(claimant.partyId);
      juizado.partyIds.push(claimant.partyId);
      juizado.reasons[claimant.partyId] = "adult";
    }
  }
  return {
    proceedings: [juizado, comum].filter((proceeding) => proceeding.partyIds.length > 0),
    claimUnknown,
    family: !choosing ? "single" : together ? "together" : "split",
    ceilingCents: input.ceilingCents,
    rule: PROCEEDINGS_RULE_VERSION,
  };
}

// ---------- The plan of a case ----------

/** A claimant of the case, as the record holds them. */
export type CaseClaimant = {
  partyId: string;
  birthDate: string | null;
  city: string | null;
  uf: string | null;
  claimCents: number | null;
};

/** A comarca of a state court, as the court's own table writes it, with the city it covers. */
export type Comarca = { court: string; comarca: string; municipality: string };

/** A state court and its state. */
export type StateCourt = { acronym: string; uf: string };

/** A lawsuit OneJur plans for a case. */
export type PlannedLawsuit = {
  kind: ProceedingKind;
  court: string | null;
  comarca: string | null;
  forum: { basis: ForumBasis; city: string; uf: string } | null;
  claimants: { partyId: string; reason: ClaimantReason; priority: boolean; claimCents: number | null }[];
  /** What the plan could not say and a person checks: where the claimants live, the court of the state, the comarca. */
  toCheck: ("domicile_unknown" | "court_unknown" | "comarca_unknown" | "birth_unknown" | "no_signer")[];
};

export type CasePlan = {
  lawsuits: PlannedLawsuit[];
  family: FamilyPlan;
  ceilingCents: number;
  rule: typeof LAWSUIT_PLAN_RULE;
};

/**
 * The lawsuits of a case: the kind of each by who claims, the forum at the domicile of its first claimant of age (or
 * of the first one when all are minors, who live with who answers for them), the state court of that state and its
 * comarca by the court's table. A claimant whose birth the record lacks is planned as of age, and said to be checked.
 */
export function planCase(input: {
  claimants: CaseClaimant[];
  day: string;
  minimumWageCents: number;
  ceilingInMinimumWages: number;
  familyChoice?: FamilyChoice;
  courts: readonly StateCourt[];
  comarcas: readonly Comarca[];
}): CasePlan {
  const ceilingCents = smallClaimsCeilingCents(input.minimumWageCents, input.ceilingInMinimumWages);
  const byId = new Map(input.claimants.map((claimant) => [claimant.partyId, claimant]));
  const kinds = planProceedings({
    ceilingCents,
    familyChoice: input.familyChoice,
    claimants: input.claimants.map((claimant) => ({
      partyId: claimant.partyId,
      minor: isMinorOn(claimant.birthDate, input.day) === true,
      claimCents: claimant.claimCents,
    })),
  });
  const lawsuits = kinds.proceedings.map((proceeding): PlannedLawsuit => {
    const members = proceeding.partyIds.map((id) => byId.get(id)!);
    const toCheck = new Set<PlannedLawsuit["toCheck"][number]>();
    if (members.some((member) => ageOn(member.birthDate, input.day) === null)) toCheck.add("birth_unknown");
    const home =
      members.find((member) => isMinorOn(member.birthDate, input.day) !== true && member.city && member.uf) ??
      members.find((member) => member.city && member.uf) ??
      null;
    const forum = decideForum({
      basis: "domicile",
      domicile: home ? { city: home.city!, uf: home.uf! } : null,
      chosen: null,
      linked: null,
      reason: null,
    });
    let court: string | null = null;
    let comarca: string | null = null;
    if (forum.ok) {
      court = input.courts.find((c) => c.uf === forum.place.uf)?.acronym ?? null;
      if (!court) toCheck.add("court_unknown");
      const key = cityKey(forum.place.city);
      comarca = input.comarcas.find((c) => c.court === court && cityKey(c.municipality) === key)?.comarca ?? null;
      if (court && !comarca) toCheck.add("comarca_unknown");
    } else {
      toCheck.add("domicile_unknown");
    }
    return {
      kind: proceeding.kind,
      court,
      comarca,
      forum: forum.ok ? { basis: "domicile", city: forum.place.city, uf: forum.place.uf } : null,
      claimants: members.map((member) => ({
        partyId: member.partyId,
        reason: proceeding.reasons[member.partyId]!,
        priority: (ageOn(member.birthDate, input.day) ?? 0) >= PRIORITY_AGE,
        claimCents: member.claimCents,
      })),
      toCheck: [...toCheck],
    };
  });
  return { lawsuits, family: kinds.family, ceilingCents, rule: LAWSUIT_PLAN_RULE };
}

/** A lawsuit of the plan with who signs it, by the rule of the five causes per state (TB-020a). */
export type SignedLawsuit = PlannedLawsuit & {
  signers: string[];
  signerKind: "registered" | "occasional" | "none";
  /** For an occasional signer: their causes in that state this year, this one counted. */
  signerCount: number | null;
};

/**
 * Who signs each lawsuit of a plan (parity TB-020a; inscricao-suplementar-v1 of ./state-count.ts): the signers
 * registered at the bar of the court's state; with none, the first who stays within five causes there this year,
 * counting what is already theirs and each lawsuit of the same plan given to them; with nobody who fits, the lawsuit
 * waits for the firm ("no_signer"). A lawsuit with no court yet keeps every signer, as before the rule.
 */
export function assignSigners(
  plan: CasePlan,
  courts: readonly StateCourt[],
  signers: readonly { id: string; ufs: readonly string[]; causes: Readonly<Record<string, number>> }[],
): CasePlan & { lawsuits: SignedLawsuit[] } {
  const extra = new Map<string, number>();
  const lawsuits = plan.lawsuits.map((lawsuit): SignedLawsuit => {
    const uf = courts.find((c) => c.acronym === lawsuit.court)?.uf ?? null;
    if (!uf) return { ...lawsuit, signers: signers.map((s) => s.id), signerKind: "registered", signerCount: null };
    const causes: Record<string, number> = {};
    for (const s of signers) causes[s.id] = (s.causes[uf] ?? 0) + (extra.get(`${s.id}:${uf}`) ?? 0);
    const choice = signersForState({
      uf,
      signers: signers.map((s) => ({ id: s.id, registeredUfs: [...s.ufs] })),
      causes,
    });
    if (choice.kind === "none") {
      return {
        ...lawsuit,
        toCheck: [...lawsuit.toCheck, "no_signer"],
        signers: [],
        signerKind: "none",
        signerCount: null,
      };
    }
    for (const id of choice.ids) extra.set(`${id}:${uf}`, (extra.get(`${id}:${uf}`) ?? 0) + 1);
    return {
      ...lawsuit,
      signers: [...choice.ids],
      signerKind: choice.kind,
      signerCount: choice.kind === "occasional" ? choice.count : null,
    };
  });
  return { ...plan, lawsuits };
}
