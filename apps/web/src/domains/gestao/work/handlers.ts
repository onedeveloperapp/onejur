// The handlers of the firm's management's work (docs/PLANO.md 4.5, F11). Declared in kinds.ts.
import { caseClosing, keepClosing, type Closing, type ClosingNeed } from "@onejur/rules/fechamento-do-caso";
import type { Handler } from "../../../infra/worker/types.ts";
import { digestEmpty, readWeekFacts, weeklyPhase } from "../views/resumo.ts";

interface ClosingFactsRow {
  org_id: string;
  rev: number | string;
  signed: (string | null)[];
  needs: ClosingNeed[];
  kept: Closing | null;
}

// When a case closed (CA-012, TR-056): the rule reads the facts the database gives, decides, and its decision is
// stored with the revision those facts were read at, in the transaction that ends the job. A case closes once.
const closing: Handler = async ({ job, sql }) => {
  const [row] = await sql<{ f: ClosingFactsRow | null }[]>`select worker.closing_facts(${job.key}::uuid) as f`;
  const facts = row?.f;
  if (!facts) return;
  const decided = keepClosing(facts.kept, caseClosing({ signed: facts.signed ?? [], needs: facts.needs ?? [] }));
  if (facts.kept?.closedAt) return;
  return async (tx) => {
    await tx`select worker.closing_save(${job.key}::uuid, ${tx.json({ ...decided })}::jsonb, ${String(facts.rev)}::bigint)`;
  };
};

interface OwedFirm {
  org_id: string;
  people: string[] | null;
  facts: unknown;
}

/** Firms read per round: each round reserves every person of them, so the next round reads the next firms. */
const FIRMS_PER_ROUND = 5;

// The weekly summary (TR-080): in a Monday's window, each person owed the week's summary has their turn reserved with
// whether the week has anything to say (an empty one is kept as skipped); the e-mail itself goes by ops.email_send.
// Past the window, whoever is still owed the week is recorded as skipped.
const weeklyDigest: Handler = async ({ sql, signal, log }) => {
  const { week, phase } = weeklyPhase(new Date());
  if (phase === "after") {
    const [row] = await sql<{ n: number }[]>`select worker.weekly_digest_skip(${week}::date) as n`;
    if (row?.n) log("weekly_digest_skipped", { week, people: row.n });
    return;
  }
  if (phase !== "window") return;
  const done = { queued: 0, nothing: 0 };
  for (let round = 0; round < 200 && !signal.aborted; round += 1) {
    const [row] = await sql<{ firms: OwedFirm[] }[]>`
      select worker.weekly_digest_owed(${week}::date, ${FIRMS_PER_ROUND}) as firms`;
    const firms = row?.firms ?? [];
    if (firms.length === 0) break;
    for (const firm of firms) {
      const facts = readWeekFacts(firm.facts);
      const empty = facts ? digestEmpty(facts) : true;
      for (const person of firm.people ?? []) {
        if (signal.aborted) break;
        const [saved] = await sql<{ r: string }[]>`
          select worker.weekly_digest_reserve(${firm.org_id}::uuid, ${person}::uuid, ${week}::date, ${empty}) as r`;
        if (saved?.r === "queued") done.queued += 1;
        else if (saved?.r === "nothing") done.nothing += 1;
      }
    }
  }
  if (done.queued || done.nothing) log("weekly_digest_reserved", { week, ...done });
};

export const handlers: Record<string, Handler> = {
  "work.closing": closing,
  "work.weekly_digest": weeklyDigest,
};
