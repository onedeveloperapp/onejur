// Where a case stands for its client, in one word, from what their link shows (parity CA-063, AT-031): what the link's
// "Seu caso" says and what OneJur's turn tells a client who asks how the case is, so both say the same. The first that
// holds wins: a closed case; a paper to sign; questions about the account; the order of the facts to confirm; the
// account to tell; the account being organized; signed with nothing owed; documents owed; documents being checked;
// everything received; or the firm at work.

export type ClientNeedState =
  "owed" | "refused" | "sending" | "checking" | "to_decide" | "accepted" | "not_have" | string;

/** What the client owes now: never sent, refused, or still on its way. */
export const OWED_STATES: ReadonlySet<string> = new Set(["owed", "refused", "sending"]);

export interface ClientFacts {
  case: { stage: string } | null;
  needs: readonly { state: ClientNeedState }[];
  signatures: readonly { state: string }[];
  account: {
    asked: boolean;
    questions: readonly unknown[];
    sent: number;
    transcribing: number;
    order: { state: string; answer: string | null; chronology: string | null } | null;
  } | null;
}

export type ClientNow =
  | "closed"
  | "sign"
  | "questions"
  | "order"
  | "account"
  | "organizing"
  | "signed"
  | "documents"
  | "checking"
  | "done"
  | "firm";

export function clientNow(facts: ClientFacts): ClientNow {
  const stage = facts.case?.stage;
  if (stage === "closed" || stage === "refused") return "closed";
  const owed = facts.needs.filter((need) => OWED_STATES.has(need.state));
  const account = facts.account;
  const asked = account?.asked === true;
  const order = account?.order ?? null;
  if (facts.signatures.some((s) => s.state === "open")) return "sign";
  if (asked && (account?.questions.length ?? 0) > 0) return "questions";
  if (asked && order?.state === "ready" && order.answer === null && order.chronology !== null) return "order";
  if (asked && (account?.sent ?? 0) === 0) return "account";
  if (asked && ((account?.transcribing ?? 0) > 0 || order?.state === "ordering" || order?.state === "to_approve"))
    return "organizing";
  if (facts.signatures.length > 0 && owed.length === 0) return "signed";
  if (owed.length > 0) return "documents";
  if (facts.needs.some((need) => need.state === "checking" || need.state === "to_decide")) return "checking";
  if (facts.needs.length > 0) return "done";
  return "firm";
}
