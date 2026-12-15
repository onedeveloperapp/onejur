/**
 * When a case closed (`fechamento-v1`, the owner, 2026-11-10; parity CA-012, TR-056): a case closes when its client
 * signed the power of attorney or the fee contract and every document the case needs to go to court was accepted,
 * counted once per case, on the day the later of the two came. Pure: the facts come in, the worker stores what this
 * decides with the rule's version (cases.closings), and the goals and the weekly summary count the stored days.
 *
 * - The signature is the first paper of the case its client signed (an envelope that came back signed); a paper sent
 *   to be signed and never signed counts nothing.
 * - The documents are the case's essential needs: all of them accepted, on the moment the last of them was. A case
 *   with no essential need has no such moment, and a need refused, owed or being checked holds the closing until a
 *   document of it is accepted.
 * - A case closes once: a closing already kept is never undone nor moved by a later fact (`keepClosing`).
 */

export const CLOSING_RULE_VERSION = "fechamento-v1";

export interface ClosingNeed {
  /** Without it the case does not go to court. */
  essential: boolean;
  /** The state of the need: owed, sending, checking, to_decide, accepted, refused, not_have. */
  state: string;
  /** Since when the need is in its state: for an accepted one, when it was accepted. */
  since: string | null;
}

export interface ClosingFacts {
  /** When each paper of the case came back signed (instants). */
  signed: readonly (string | null)[];
  needs: readonly ClosingNeed[];
}

export interface Closing {
  signedAt: string | null;
  papersAt: string | null;
  closedAt: string | null;
  /** The day of Brasília the case closed on ("YYYY-MM-DD"). */
  closedOn: string | null;
  ruleVersion: string;
}

const BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const instant = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? at : null;
};

const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());

/** When the case closed from its facts, or nulls where a fact has not come yet. */
export function caseClosing(facts: ClosingFacts): Closing {
  const signed = facts.signed.map(instant).filter((at): at is number => at !== null);
  const signedAt = signed.length > 0 ? Math.min(...signed) : null;
  const essential = facts.needs.filter((need) => need.essential);
  const accepted = essential.map((need) => (need.state === "accepted" ? instant(need.since) : null));
  const papersAt =
    essential.length > 0 && accepted.every((at) => at !== null) ? Math.max(...(accepted as number[])) : null;
  const closedAt = signedAt !== null && papersAt !== null ? Math.max(signedAt, papersAt) : null;
  return {
    signedAt: iso(signedAt),
    papersAt: iso(papersAt),
    closedAt: iso(closedAt),
    closedOn: closedAt === null ? null : BRASILIA.format(closedAt),
    ruleVersion: CLOSING_RULE_VERSION,
  };
}

/** A case closes once: the closing kept stays, whatever the facts say later; until then, what they say now. */
export function keepClosing(kept: Closing | null, now: Closing): Closing {
  return kept?.closedAt ? kept : now;
}
