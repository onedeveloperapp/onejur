// What a lawsuit came to, read from a publication by the rules (parity TB-063 to TB-066; resultado-v1, sentenca-v1,
// acordo-v1, acordao-v1, pedidos-v1): the facts its words say, kept as OneJur's with the court's words beside them, or
// waiting for a person where the firm keeps them. The AI decides nothing here: the rules read the words.
import { decidesEmbargos, judgmentOf } from "@onejur/rules/judgment";
import { factsOfPublication, OUTCOME_RULE } from "@onejur/rules/outcome";
import type { TransactionSql } from "postgres";
import type { Handler } from "../../../infra/worker/types.ts";

export const outcomeHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<
    { t: { org_id: string; body: string; document_type: string | null; category: string | null } | null }[]
  >`
    select worker.outcome_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const facts = factsOfPublication(t.body, t.document_type);
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ n: number }[]>`
      select worker.outcome_saved(${id}::uuid, ${tx.json(facts as never)}::jsonb, ${OUTCOME_RULE}) as n`;
    log("outcome_read", { publication: id, facts: saved?.n ?? 0, kinds: facts.map((f) => f.kind) });
    // A decision the rules could not read as anything, which may be the judgment: the firm is asked, once (TB-028).
    if (
      facts.length === 0 &&
      t.category === "decisao" &&
      judgmentOf({ documentType: t.document_type, text: t.body }) !== false
    ) {
      await tx`select worker.judgment_ask(${id}::uuid)`;
    }
    // The decision of the embargos reopens the term of the appeal (TB-040, embargos-v1).
    if (decidesEmbargos(t.body)) {
      const [reopened] = await tx<{ n: number }[]>`select worker.embargos_decided(${id}::uuid) as n`;
      log("embargos_decided", { publication: id, reopened: reopened?.n ?? 0 });
    }
  };
};
