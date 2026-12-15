import { hostOfLink, systemOfHost } from "@onejur/courts/djen-systems";
import type { CourtSystemName, LawsuitKindName } from "@onejur/courts/djen-systems";

/**
 * The sample of the comparative test of the aggregators (D32, parity TB-062), chosen from the public DJEN (pure): the
 * lawsuits of the courts a firm of OneJur files in, a small-claims one and an ordinary civil one of each, spread over
 * the systems each court's communications link to. The DJEN publishes what any court sends a lawyer, so a day of a
 * court's communications holds lawsuits in course in every system it runs; a lawsuit with a communication of a recent
 * day has movements of that day, which is what the test measures the aggregators against.
 *
 * Only the class codes of the CNJ's unified tables count, never the words of a class or a unit: 436 is the
 * small-claims civil procedure and 7 the ordinary civil one, so no criminal, tax or family lawsuit enters.
 */

/** The class of the small-claims civil procedure and of the ordinary civil one, in the CNJ's unified tables. */
const CLASS_KIND: Record<number, LawsuitKindName> = { 436: "juizado", 7: "comum" };

/** One lawsuit a communication of the DJEN is of, as the sample keeps it: its number, court, kind and system. */
export type SampleCandidate = {
  cnj: string;
  court: string;
  kind: LawsuitKindName;
  system: CourtSystemName;
};

/** A communication of the DJEN as it comes (the fields this reads of it). */
export type DjenListed = {
  numero_processo?: unknown;
  siglaTribunal?: unknown;
  codigoClasse?: unknown;
  link?: unknown;
};

/** The lawsuit a communication is of, when it is a civil one of a small-claims or ordinary procedure; null otherwise. */
export function candidateOf(item: DjenListed): SampleCandidate | null {
  const cnj = String(item.numero_processo ?? "").replace(/\D/g, "");
  const court = String(item.siglaTribunal ?? "")
    .trim()
    .toUpperCase();
  const kind = CLASS_KIND[Number(item.codigoClasse)];
  const system = systemOfHost(hostOfLink(typeof item.link === "string" ? item.link : null));
  if (!/^\d{20}$/.test(cnj) || !/^[A-Z0-9]{2,8}$/.test(court) || !kind || !system) return null;
  return { cnj, court, kind, system };
}

/**
 * Up to `per` lawsuits of each kind of each court, each lawsuit once, taken a system at a time in turn (in the order
 * the court's communications first named them), so a court that runs two systems is read in both.
 */
export function chooseSample(candidates: readonly SampleCandidate[], per: number): SampleCandidate[] {
  const seen = new Set<string>();
  const groups = new Map<string, Map<CourtSystemName, SampleCandidate[]>>();
  for (const one of candidates) {
    if (seen.has(one.cnj)) continue;
    seen.add(one.cnj);
    const key = `${one.court}:${one.kind}`;
    const bySystem = groups.get(key) ?? new Map<CourtSystemName, SampleCandidate[]>();
    groups.set(key, bySystem);
    bySystem.set(one.system, [...(bySystem.get(one.system) ?? []), one]);
  }
  const chosen: SampleCandidate[] = [];
  for (const bySystem of groups.values()) {
    const queues = [...bySystem.values()].map((list) => [...list]);
    let taken = 0;
    while (taken < per && queues.some((queue) => queue.length > 0)) {
      for (const queue of queues) {
        const next = queue.shift();
        if (!next || taken >= per) continue;
        chosen.push(next);
        taken += 1;
      }
    }
  }
  return chosen;
}

/** Whether every court asked has its `per` lawsuits of each kind. */
export function sampleFull(chosen: readonly SampleCandidate[], court: string, per: number): boolean {
  const of = (kind: LawsuitKindName) => chosen.filter((one) => one.court === court && one.kind === kind).length;
  return of("juizado") >= per && of("comum") >= per;
}
