// The POP OneJur proposes on the confirmed deadlines a page shows (parity TR-034), for the deadlines' cards on
// `/prazos` and on the case: one read for all of them (for who works the deadlines; nobody else gets any), each step
// dated by the rule over the court's calendar, the same count the command makes when a person applies it. A read that
// fails leaves the cards as they are: the proposal is an offer, never what a card stands on.
import type { ReactNode } from "react";
import { PopProposalBox } from "../../../../domains/tarefas/client.ts";
import { proposedSteps, readPopProposals, tarefasIslandWords } from "../../../../domains/tarefas/index.ts";
import type { Claims } from "../../../../infra/db.ts";
import { applyPopToDeadlineAction, declinePopAction } from "./actions.ts";

export async function popProposalsFor(
  claims: Claims,
  deadlineIds: readonly string[],
): Promise<Record<string, ReactNode>> {
  if (deadlineIds.length === 0) return {};
  const read = await readPopProposals(claims, deadlineIds).catch(() => null);
  if (!read?.viewer.ok || !read.proposals || read.viewer.visit) return {};
  const words = tarefasIslandWords(["proposal.", "field.nobody", "error."]);
  return Object.fromEntries(
    read.proposals.map((proposal) => [
      proposal.deadline_id,
      <PopProposalBox
        key={proposal.deadline_id}
        deadline={proposal.deadline_id}
        popId={proposal.pop.id}
        name={proposal.pop.name}
        steps={proposedSteps(proposal)}
        apply={applyPopToDeadlineAction}
        decline={declinePopAction}
        words={words}
      />,
    ]),
  );
}
