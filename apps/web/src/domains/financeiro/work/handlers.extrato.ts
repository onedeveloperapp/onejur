// The handlers of the books' part "extrato" (docs/PLANO.md 4.5, F10): the rule conciliacao-v1 over a statement's lines
// (FI-017), the AI's reading of what it left (FI-019) and the reading of a statement sent as a PDF (FI-016). The rule
// runs here, in TypeScript, the one copy (packages/rules); the database checks again and applies what it decided in
// the transaction that ends the job. Joined by handlers.ts.
import {
  conciliacaoKnobs,
  decideLines,
  lineKeys,
  readStatementPdfOutput,
  type ConciliacaoDecision,
  type PendingLine,
} from "@onejur/rules/conciliacao";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler, type JobContext } from "../../../infra/worker/types.ts";
import {
  categorizeAnswers,
  categorizeBriefing,
  CATEGORIZE_TASK,
  STATEMENT_PDF_TASK,
  type CategorizeTarget,
} from "./extrato-ia.ts";
import { kinds } from "./kinds.extrato.ts";

type Json = Parameters<TransactionSql["json"]>[0];

const tries = (kind: string) => kinds.find((k) => k.kind === kind)?.maxAttempts ?? 3;

interface LineRow {
  id: string;
  account_id: string;
  posted_on: string;
  cents: number | string;
  memo: string;
  repeat_of?: string | null;
}

interface DecideTarget {
  org_id: string;
  statement_id: string;
  knobs: unknown;
  lines: LineRow[];
  shares?: {
    id: string;
    payable_cents: number | string;
    due_on: string | null;
    cpf: string | null;
    name: string | null;
  }[];
  releases?: { fact_id: string; ordered_on: string; ordered_cents: number | string | null; cnj: string | null }[];
  bills?: { id: string; direction: "pay" | "receive"; rest_cents: number | string; due_on: string }[];
  entries?: { id: string; account_id: string; cents: number | string; occurred_on: string }[];
  others?: LineRow[];
  rules?: { id: string; words: string; direction: "in" | "out" }[];
}

const pending = (row: LineRow): PendingLine => ({
  id: row.id,
  accountId: row.account_id,
  postedOn: row.posted_on,
  cents: Number(row.cents),
  memo: row.memo ?? "",
  repeatOf: row.repeat_of ?? null,
});

/** A decision as worker.lines_decided reads it. */
function decisionRow(decision: ConciliacaoDecision): Record<string, string | number> {
  const base = { line: decision.lineId, step: decision.step };
  switch (decision.step) {
    case "share":
      return { ...base, share: decision.shareId };
    case "release":
      return { ...base, fact: decision.factId };
    case "bill":
      return {
        ...base,
        bill: decision.billId,
        base: decision.baseCents,
        extra: decision.extraCents,
        discount: decision.discountCents,
      };
    case "entry":
      return { ...base, entry: decision.entryId };
    case "transfer":
      return { ...base, other: decision.otherLineId };
    case "rule":
      return { ...base, rule: decision.ruleId };
    default:
      return base;
  }
}

/** The rule over a statement's lines, from what the database holds around their days. */
export function decideFromTarget(target: DecideTarget): ConciliacaoDecision[] {
  return decideLines(
    target.lines.map(pending),
    {
      shares: (target.shares ?? []).map((s) => ({
        id: s.id,
        payableCents: Number(s.payable_cents),
        dueOn: s.due_on,
        cpf: s.cpf,
        name: s.name,
      })),
      releases: (target.releases ?? []).map((r) => ({
        factId: r.fact_id,
        orderedOn: r.ordered_on,
        orderedCents: r.ordered_cents === null ? null : Number(r.ordered_cents),
        cnj: r.cnj,
      })),
      bills: (target.bills ?? []).map((b) => ({
        id: b.id,
        direction: b.direction,
        restCents: Number(b.rest_cents),
        dueOn: b.due_on,
      })),
      entries: (target.entries ?? []).map((e) => ({
        id: e.id,
        accountId: e.account_id,
        cents: Number(e.cents),
        occurredOn: e.occurred_on,
      })),
      lines: (target.others ?? []).map(pending),
      rules: target.rules ?? [],
    },
    conciliacaoKnobs(target.knobs),
  );
}

interface PdfTarget {
  org_id: string;
  statement_id: string;
  file_state: "reserved" | "stored" | "rejected" | null;
  file_rejected: string | null;
  bucket: string | null;
  path: string | null;
  mime: string | null;
  bytes: number | string | null;
  sha256: string;
}

/** The largest PDF the model takes (Anthropic's 32 MB a request; the purpose's own limit is 10 MB). */
const PDF_MOST_BYTES = 10 * 1024 * 1024;

/** A run that failed: tried again while tries are left, else said as the code the statement keeps. */
function lastTry(ctx: JobContext, code: string): void {
  if (ctx.job.attempts < tries(ctx.job.kind)) throw new Error(`fin_${code}`.slice(0, 60));
}

export const handlers: Record<string, Handler> = {
  "fin.decide_lines": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: DecideTarget | null }[]>`select worker.decide_lines_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const decisions = decideFromTarget(target).map(decisionRow);
    return async (tx: TransactionSql) => {
      const [done] = await tx<{ r: { decided: number; left: number } }[]>`
        select worker.lines_decided(${id}::uuid, ${tx.json(decisions as Json)}::jsonb) as r`;
      ctx.log("fin_lines_decided", { statement: id, decided: done?.r.decided, left: done?.r.left });
    };
  },

  "fin.categorize_lines": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: CategorizeTarget | null }[]>`select worker.categorize_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const briefing = categorizeBriefing(target);
    const asked = target.lines.map((line) => line.id);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: CATEGORIZE_TASK,
      input: { extrato: id, briefing },
      messages: [{ role: "user", content: briefing }],
      subjectType: "fin_statement",
      subjectId: id,
      requestedBy: null,
    });
    let answers: ReturnType<typeof categorizeAnswers> = [];
    let runId: string | null = "runId" in result && result.runId ? result.runId : null;
    if (result.kind === "finished" || result.kind === "replayed") {
      // An answer held for a person or only watched enters nothing: the lines wait for a person.
      if (!result.approval && !result.shadow) answers = categorizeAnswers(target, result.output);
    } else if (result.kind === "failed") {
      lastTry(ctx, result.code);
      runId = null;
    }
    // A refusal (the firm's ceiling, the month's quota) or the last failed try: every line handed waits for a person.
    return async (tx: TransactionSql) => {
      const [done] = await tx<{ r: { entered: number; suggested: number } }[]>`
        select worker.lines_categorized(${id}::uuid, ${runId}::uuid, ${tx.json(answers as unknown as Json)}::jsonb,
          ${asked}::uuid[]) as r`;
      ctx.log("fin_lines_categorized", {
        statement: id,
        outcome: result.kind,
        entered: done?.r.entered,
        suggested: done?.r.suggested,
      });
    };
  },

  "fin.read_statement_pdf": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: PdfTarget | null }[]>`select worker.statement_pdf_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const finish =
      (problem: string | null, gap: number | null, read: Record<string, unknown>, runId: string | null) =>
      async (tx: TransactionSql) => {
        const [done] = await tx<{ s: string }[]>`
          select worker.statement_pdf_read(${id}::uuid, ${runId}::uuid, ${problem}, ${gap},
            ${tx.json(read as Json)}::jsonb) as s`;
        ctx.log("fin_statement_pdf", { statement: id, outcome: done?.s, problem });
      };
    if (!target.file_state || !target.bucket || !target.path) return finish("file_missing", null, {}, null);
    if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 3_000));
    if (target.file_state === "rejected") return finish("file_rejected", null, {}, null);
    if (target.mime !== "application/pdf") return finish("not_pdf", null, {}, null);
    if (Number(target.bytes ?? 0) > PDF_MOST_BYTES) return finish("too_large", null, {}, null);
    const file = await objectReader(target.bucket).read(target.path, ctx.signal);
    if (!file.ok && file.code === "not_found") return finish("file_missing", null, {}, null);
    if (!file.ok) throw storeFailure(file.code);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: STATEMENT_PDF_TASK,
      input: { arquivo: target.sha256 },
      messages: [
        {
          role: "user",
          content: "Leia o extrato ou a fatura de cartão deste PDF.",
          attachments: [
            { kind: "document", mime: "application/pdf", dataBase64: Buffer.from(file.bytes).toString("base64") },
          ],
        },
      ],
      subjectType: "fin_statement",
      subjectId: id,
      requestedBy: null,
    });
    const runId = "runId" in result && result.runId ? result.runId : null;
    if (result.kind === "refused") return finish("reading_refused", null, {}, runId);
    if (result.kind === "failed") {
      lastTry(ctx, result.code);
      return finish("reading_failed", null, {}, runId);
    }
    if (result.approval || result.shadow) return finish("reading_held", null, {}, runId);
    const read = readStatementPdfOutput(result.output);
    if (!read.ok) return finish(read.code, read.differenceCents ?? null, {}, runId);
    const keys = lineKeys(read.lines);
    return finish(
      null,
      null,
      {
        starts_on: read.startsOn,
        ends_on: read.endsOn,
        balance_cents: read.balance?.cents ?? null,
        balance_on: read.balance?.on ?? null,
        note: read.note,
        lines: read.lines.map((line, index) => ({
          posted_on: line.postedOn,
          cents: line.cents,
          memo: line.memo,
          bank_id: null,
          base: keys[index]?.base,
          key: keys[index]?.key,
        })),
      },
      runId,
    );
  },
};
