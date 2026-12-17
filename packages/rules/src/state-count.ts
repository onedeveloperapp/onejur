/**
 * The count of a lawyer's causes per state, against the supplementary
 * registration at the bar.
 *
 * A lawyer who practices habitually in another state's section registers
 * there too; habitual is "the judicial intervention that exceeds five causes
 * a year" (Lei 8.906/1994, art. 10, §2; Provimento CFOAB 178/2017 details it:
 * up to five a year is occasional). A mass-litigation firm files for
 * passengers all over Brazil, so it counts, per lawyer and per state, the
 * causes of a calendar year, and says where one more would cross the line
 * without a registration there.
 *
 * What counts as a cause (one the lawyer signs, filed in that state's court)
 * is decided by the caller from the lawsuits; this only counts and compares.
 * Some sections have proposed counting a mere power of attorney in the
 * records too (a consultation pending at the Federal Council in 2026): the
 * caller may hand those in as well.
 */

export const STATE_COUNT_RULE_VERSION = "inscricao-suplementar-v1";

/** More than this many causes in a year, in a state, is habitual practice there. */
export const OCCASIONAL_CAUSES_PER_YEAR = 5;

export type CauseInState = { uf: string; year: number };

export type StateCount = {
  uf: string;
  count: number;
  /** The lawyer has a registration there (the principal or a supplementary one). */
  registered: boolean;
  /** More than five causes this year: habitual practice there. */
  habitual: boolean;
  /** Habitual, and no registration there. */
  needsSupplementary: boolean;
  /** How many more causes stay occasional there; null where the lawyer is registered. */
  remaining: number | null;
};

export function countCausesByState(input: { registeredUfs: string[]; causes: CauseInState[]; year: number }): {
  year: number;
  states: StateCount[];
  rule: typeof STATE_COUNT_RULE_VERSION;
} {
  const registered = new Set(input.registeredUfs.map((uf) => uf.trim().toUpperCase()));
  const counts = new Map<string, number>();
  for (const cause of input.causes) {
    if (cause.year !== input.year) continue;
    const uf = cause.uf.trim().toUpperCase();
    counts.set(uf, (counts.get(uf) ?? 0) + 1);
  }
  const states = [...counts.entries()]
    .map(([uf, count]): StateCount => {
      const isRegistered = registered.has(uf);
      const habitual = count > OCCASIONAL_CAUSES_PER_YEAR;
      return {
        uf,
        count,
        registered: isRegistered,
        habitual,
        needsSupplementary: habitual && !isRegistered,
        remaining: isRegistered ? null : Math.max(0, OCCASIONAL_CAUSES_PER_YEAR - count),
      };
    })
    .sort((left, right) => right.count - left.count || left.uf.localeCompare(right.uf));
  return { year: input.year, states, rule: STATE_COUNT_RULE_VERSION };
}

/** Whether one more cause in a state would make the practice there habitual without a registration. */
export function oneMoreNeedsSupplementary(count: StateCount | undefined, uf: string, registeredUfs: string[]): boolean {
  if (registeredUfs.map((value) => value.trim().toUpperCase()).includes(uf.trim().toUpperCase())) return false;
  return (count?.count ?? 0) + 1 > OCCASIONAL_CAUSES_PER_YEAR;
}

/**
 * The states a firm says it works in where none of its lawyers is registered at the bar, in the order given: there each
 * lawyer files at most five causes a year before a supplementary registration is owed, so the firm hears it when it
 * says where it works, not when a filing stops. Pure.
 */
export function statesWithoutRegistration(input: { states: string[]; registeredUfs: string[] }): string[] {
  const registered = new Set(input.registeredUfs.map((uf) => uf.trim().toUpperCase()));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const state of input.states) {
    const uf = state.trim().toUpperCase();
    if (!uf || registered.has(uf) || seen.has(uf)) continue;
    seen.add(uf);
    out.push(uf);
  }
  return out;
}

/** A person who may sign for the firm (a partner or a lawyer), with the states where they are registered at the bar. */
export type Signer = { id: string; registeredUfs: string[] };

export type SignersChoice =
  | { kind: "registered"; ids: string[] }
  /** Nobody registered in the state: the first signer whose causes there still stay occasional, said on the timeline. */
  | { kind: "occasional"; ids: [string]; count: number }
  /** Nobody fits: the case waits for who signs, with the reason. */
  | { kind: "none"; reason: "no_signers" | "all_habitual" };

/**
 * Who signs a lawsuit at a court of a state (parity TB-020a; `inscricao-suplementar-v1`): every signer registered in
 * that state; with none, the first signer (in the order handed in) who is registered somewhere and for whom one more
 * cause there stays occasional. `causes` counts, per signer, the causes of the year in that state already: the lawsuits
 * filed in the year, the planned ones of live cases and each lawsuit of the same plan already given to them.
 */
export function signersForState(input: {
  uf: string;
  signers: readonly Signer[];
  causes: Readonly<Record<string, number>>;
}): SignersChoice {
  const uf = input.uf.trim().toUpperCase();
  const known = input.signers.filter((signer) => signer.registeredUfs.length > 0);
  if (known.length === 0) return { kind: "none", reason: "no_signers" };
  const here = known.filter((signer) => signer.registeredUfs.some((value) => value.trim().toUpperCase() === uf));
  if (here.length > 0) return { kind: "registered", ids: here.map((signer) => signer.id) };
  for (const signer of known) {
    const count = Math.max(0, input.causes[signer.id] ?? 0);
    if (count + 1 <= OCCASIONAL_CAUSES_PER_YEAR) return { kind: "occasional", ids: [signer.id], count: count + 1 };
  }
  return { kind: "none", reason: "all_habitual" };
}
