// The cases' work (docs/PLANO.md 4.5). The state of a case is computed here, in the worker, and nowhere else: a
// person's command only enqueues it, so a session never calls the worker's functions (E4).
import { caseFactsOf, caseState } from "@onejur/rules/caso";
import type { Handler } from "../../../infra/worker/types.ts";

export const handlers: Record<string, Handler> = {
  "cases.state": async ({ job, sql, log }) => {
    const [row] = await sql<{ f: { org_id: string; rev: string | number; facts: unknown } | null }[]>`
      select worker.case_facts(${job.key}::uuid) as f`;
    const read = row?.f;
    if (!read) return;
    const facts = caseFactsOf(read.facts);
    if (!facts) {
      log("case_facts_unreadable", { case: job.key });
      return;
    }
    const state = caseState(facts, new Date().toISOString());
    return async (tx) => {
      await tx`select worker.case_state_save(${job.key}::uuid, ${tx.json(state as never)}::jsonb, ${String(read.rev)}::bigint)`;
    };
  },
};
