// What a judgment is worth today and the ways after a decision (parity TB-067, TB-068): the Banco Central's monthly
// rates read once a day; a final judgment updated by the rule (atualizacao-v1, Lei 14.905/2024) against its deposit,
// with the next step; and after a sentence or a judgment of appeal, the ways the rule opens (caminhos-v2) with the one
// recommended. The rules decide; OneJur never moves money.
import { pathsAfter, PATHS_RULE, recommendedPath, type LawsuitKind } from "@onejur/rules/paths";
import { depositShortfall, enforcementFine, updateAmount } from "@onejur/rules/update";
import type { TransactionSql } from "postgres";
import { indexSource } from "../../../infra/indices.ts";
import type { Handler } from "../../../infra/worker/types.ts";

const thisMonth = () => new Date().toISOString().slice(0, 7);

export const indicesHandler: Handler = async ({ log }) => {
  const source = indexSource();
  if (!source) return;
  const answers = await Promise.all(
    (["ipca", "selic"] as const).map(async (series) => ({
      series,
      answer: await source.monthly(series, "2020-01", thisMonth()),
    })),
  );
  return async (tx: TransactionSql) => {
    for (const { series, answer } of answers) {
      if (answer.kind !== "read") {
        log("indices_unavailable", { series });
        continue;
      }
      const [row] = await tx<{ n: number }[]>`
        select worker.index_rates_saved(${series}, ${tx.json(answer.rates as never)}::jsonb) as n`;
      log("indices_read", { series, months: row?.n ?? 0 });
    }
  };
};

interface AmountTarget {
  principal: number;
  correction_from: string;
  interest_from: string;
  final_on: string;
  deposited: number;
  rates: { ipca: Record<string, number>; selic: Record<string, number> };
}

/** The business days (Monday to Friday) after a day until today. */
function businessDaysSince(day: string, today: string): number {
  let count = 0;
  const at = new Date(`${day}T12:00:00Z`);
  const end = new Date(`${today}T12:00:00Z`);
  while (at < end) {
    at.setUTCDate(at.getUTCDate() + 1);
    const weekday = at.getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}

export const amountHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: AmountTarget | null }[]>`select worker.amount_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const today = new Date().toISOString().slice(0, 10);
  const updated = updateAmount({
    principalCents: t.principal,
    correctionFrom: t.correction_from,
    interestFrom: t.interest_from,
    until: today,
    before: { index: t.rates.ipca, interestMonthly: 1 },
    ipca: t.rates.ipca,
    selic: t.rates.selic,
  });
  const short = depositShortfall(updated.totalCents, t.deposited);
  const step =
    t.deposited > 0
      ? short.kind === "inteiro"
        ? "levantamento"
        : "complementacao"
      : businessDaysSince(t.final_on, today) > 15
        ? "cumprimento"
        : "aguardar";
  const result = {
    principal: t.principal,
    correctionFrom: t.correction_from,
    interestFrom: t.interest_from,
    until: today,
    corrected: updated.correctedCents,
    interest: updated.interestCents,
    total: updated.totalCents,
    deposited: t.deposited,
    short: short.shortCents,
    fine: step === "cumprimento" ? enforcementFine(updated.totalCents) : 0,
    step,
    missing: updated.missing,
    rule: updated.rule,
  };
  return async (tx: TransactionSql) => {
    const [saved] = await tx<
      { s: string }[]
    >`select worker.amount_saved(${id}::uuid, ${tx.json(result as never)}::jsonb) as s`;
    log("amount_due", { lawsuit: id, step: saved?.s, missing: updated.missing.length });
  };
};

interface PathsTarget {
  fact: string;
  stage: "sentenca" | "acordao";
  kind: LawsuitKind;
  result: "procedente" | "parcial" | "improcedente" | "provido" | "desprovido" | "nao_conhecido" | null;
  granted: number | null;
  asked: number | null;
  free_justice: boolean;
}

export const pathsHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: PathsTarget | null }[]>`select worker.paths_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const input = {
    kind: t.kind,
    stage: t.stage,
    freeJustice: t.free_justice,
    condemnation: t.granted !== null,
  };
  const options = pathsAfter(input);
  const recommended = recommendedPath({ ...input, result: t.result, askedCents: t.asked, grantedCents: t.granted });
  return async (tx: TransactionSql) => {
    await tx`select worker.paths_saved(${t.fact}::uuid, ${tx.json(options as never)}::jsonb, ${recommended}, ${PATHS_RULE})`;
    log("judgment_paths", { lawsuit: id, options: options.length, recommended });
  };
};
