// The handlers of the books' part "dinheiro" (docs/PLANO.md 4.5, F10): joined by handlers.ts. Every rule that decides
// money is a pure versioned function of @onejur/rules (honorarios-v1, exito-v1, honorario-por-ato-v1, repasse-v1); the
// database keeps what it decided with the rule's version, checks that a split adds up, and records the act. Nothing of a
// person reaches a log: ids, codes and counts only.
import { newVerifyCode, verifyUrlFor } from "@onejur/documents/codes";
import { blankPaper, writeOnPaper, type KeptPaper, type PaperMeasure } from "@onejur/documents/letterhead";
import { measureFile } from "@onejur/documents/measure";
import { STAMP_BAND, stampVerification } from "@onejur/documents/stamp";
import { actFee, feeBills, successFee, type CaseFees } from "@onejur/rules/honorarios";
import { contractBriefing, FEE_TERMS_TASK, readFeeTermsOutput } from "@onejur/rules/leitura-de-honorarios";
import { payoutDueOn, splitPayout, type PayoutClaimant } from "@onejur/rules/payout";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import type { Handler, JobRow } from "../../../infra/worker/types.ts";
import { receiptPaper, statementPaper } from "./dinheiro-papers.ts";
import { kinds } from "./kinds.dinheiro.ts";

const todayInBrasilia = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);

const num = (value: unknown): number => Number(value ?? 0);
const lastTry = (job: JobRow): boolean => job.attempts >= (kinds.find((k) => k.kind === job.kind)?.maxAttempts ?? 1);

/** What the reading of the fee terms reads (worker.fee_terms_read_target): the firm's default contract as it is now. */
interface FeeReadingTarget {
  org_id: string;
  model_id: string;
  name: string;
  body: string;
  hash: string;
  asked_by: string | null;
}

/** What the worker issues a client's paper from (worker.fin_paper_target). */
interface PaperTarget {
  org_id: string;
  kind: "recibo" | "prestacao";
  round: number;
  case_number: number;
  firm: { name: string; document: string | null };
  letterhead: { bucket: string; path: string; first: PaperMeasure; rest: PaperMeasure } | null;
  cents: number | string;
  paid_on: string;
  payer: string | null;
  about: string | null;
  person: { name: string; cpf: string | null } | null;
  statement: {
    minor: boolean;
    cnj: string | null;
    court: string | null;
    path: "firm" | "direct";
    released_cents: number | string;
    released_on: string;
    gross_cents: number | string;
    fees_cents: number | string;
    fees_percent: number | string | null;
    costs_cents: number | string;
    held: { reason: string; cents: number }[];
    payable_cents: number | string;
    paid_on: string | null;
    account: { kind: "pix" | "conta"; ends: string } | null;
  } | null;
}

/** The words of a paper, from what the database gave. */
function paperOf(target: PaperTarget, today: string) {
  const firm = target.firm.name;
  if (target.kind === "recibo") {
    return receiptPaper({
      firm,
      firmDocument: target.firm.document,
      payer: target.payer ?? target.person?.name ?? firm,
      payerCpf: target.person?.cpf ?? null,
      cents: num(target.cents),
      paidOn: target.paid_on,
      about: target.about ?? "",
      caseNumber: target.case_number,
      issuedOn: today,
    });
  }
  const s = target.statement;
  if (!s) return null;
  return statementPaper({
    firm,
    firmDocument: target.firm.document,
    person: target.person?.name ?? "",
    personCpf: target.person?.cpf ?? null,
    minor: s.minor,
    caseNumber: target.case_number,
    cnj: s.cnj,
    court: s.court,
    path: s.path,
    releasedCents: num(s.released_cents),
    releasedOn: s.released_on,
    grossCents: num(s.gross_cents),
    feesCents: num(s.fees_cents),
    feesPercent: s.fees_percent === null ? null : num(s.fees_percent),
    costsCents: num(s.costs_cents),
    held: (s.held ?? []).map((h) => ({ reason: h.reason, cents: num(h.cents) })),
    payableCents: num(s.payable_cents),
    paidOn: s.paid_on,
    account: s.account,
    issuedOn: today,
  });
}

/** What the worker writes a case's fees from (worker.fin_fees_target). */
interface FeesTarget {
  org_id: string;
  opened_on: string | null;
  bills_at: string | null;
  fees: CaseFees | null;
  contract_signed: boolean;
  terms: (CaseFees & { id: string }) | null;
}

/** What the worker splits a release from (worker.fin_split_target). */
interface SplitTarget {
  path: "firm" | "direct";
  fact_id: string;
  received_cents: number | string;
  received_on: string;
  claimants: PayoutClaimant[];
  success_percent: number | string;
  success_min_cents: number | string;
  settlement_percent: number | string | null;
  settlement: boolean;
  fees_authorized: boolean;
  costs_cents: number | string;
  transfer_days: number;
  closed: string[];
  success_billed: boolean;
  opened_on: string | null;
}

export const handlers: Record<string, Handler> = {
  // A client's paper (FI-033, FI-063): its words from the database's facts, written on the firm's paper with room at
  // each page's foot for the mark of its public code, which never names the platform; its place reserved before its
  // bytes are written; issued once in the job's last transaction. The last try that fails leaves it to a person.
  "fin.issue_client_paper": async ({ job, sql, signal, log }) => {
    const id = job.key;
    const [row] = await sql<{ t: PaperTarget | null }[]>`select worker.fin_paper_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const failed = (code: string) => async (tx: TransactionSql) => {
      await tx`select worker.fin_paper_failed(${id}::uuid, ${code})`;
      log("client_paper_failed", { paper: id, code });
    };
    const origin = process.env.APP_ORIGIN?.trim().replace(/\/+$/u, "");
    // A document whose code points nowhere is not issued: it waits for a person, failed with the code.
    if (!origin) return failed("origin_missing");
    const words = paperOf(target, todayInBrasilia());
    if (!words) return failed("paper_facts");
    try {
      const store = objectReader(target.letterhead?.bucket);
      let paper: KeptPaper;
      if (target.letterhead) {
        const read = await store.read(target.letterhead.path, signal);
        if (!read.ok) throw storeFailure(read.code);
        paper = { pdf: read.bytes, first: target.letterhead.first, rest: target.letterhead.rest };
      } else {
        paper = await blankPaper();
      }
      const code = newVerifyCode();
      const text = await writeOnPaper(
        paper,
        words.blocks,
        { title: words.title, producer: target.firm.name },
        {
          foot: STAMP_BAND,
        },
      );
      const pdf = await stampVerification(
        text,
        { firm: target.firm.name, code, url: verifyUrlFor(origin, code), namesPlatform: false },
        {
          at: { first: paper.first.margins.bottom, rest: paper.rest.margins.bottom },
          left: { first: paper.first.margins.left, rest: paper.rest.margins.left },
        },
      );
      const measure = await measureFile(pdf);
      const [place] = await sql<{ file_id: string; path: string }[]>`
        select * from worker.fin_paper_reserve(${id}::uuid, ${pdf.byteLength})`;
      // Voided, or issued by another try, while this one wrote.
      if (!place) return;
      const wrote = await objectReader().write(place.path, pdf, "application/pdf", signal);
      if (!wrote.ok) throw storeFailure(wrote.code);
      log("client_paper_written", { paper: id, kind: target.kind, pages: measure.pages, bytes: measure.bytes });
      return async (tx) => {
        await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
          ${measure.detectedMime}, ${measure.pages})`;
        await tx`select worker.fin_paper_issued(${id}::uuid, ${place.file_id}::uuid, ${code}, ${words.title})`;
      };
    } catch (error) {
      if (!lastTry(job)) throw error;
      const code = (error as { code?: unknown }).code;
      return failed(typeof code === "string" && /^[a-z][a-z0-9_]{1,59}$/u.test(code) ? code : "render_failed");
    }
  },

  // A case's fees (FI-043, FI-044): the terms in force once the client signed the fee contract and the case has no
  // fees yet, then the bills honorarios-v1 computes, written once where the books are open.
  "fin.fees_on_contract": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: FeesTarget | null }[]>`select worker.fin_fees_target(${job.key}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const terms = !target.fees && target.contract_signed ? target.terms : null;
    const fees = target.fees ?? terms;
    if (!fees) return;
    const { rule, bills } = feeBills(
      {
        entryCents: num(fees.entryCents),
        installments: num(fees.installments),
        installmentCents: num(fees.installmentCents),
        monthlyCents: num(fees.monthlyCents),
        monthlyMonths: num(fees.monthlyMonths),
      },
      todayInBrasilia(),
    );
    return async (tx) => {
      const [saved] = await tx<{ n: number }[]>`
        select worker.fin_fees_save(${job.key}::uuid, ${terms?.id ?? null}::uuid, ${tx.json(bills as never)}::jsonb,
          ${rule}) as n`;
      log("fees_written", { case: job.key, bills: saved?.n ?? 0, terms: terms !== null, rule });
    };
  },

  // A fee per act (FI-045): honorario-por-ato-v1 decides from the act and the case's fees.
  "fin.act_fee": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: Record<string, unknown> | null }[]>`select worker.fin_act_fee_target(${job.key}) as t`;
    const t = row?.t;
    if (!t || t.billed === true) return;
    const decided = actFee({
      act: t.act === "appeal" ? "appeal" : "hearing",
      hearingCents: num(t.hearing_cents),
      appealCents: num(t.appeal_cents),
      actOn: String(t.act_on),
      booksOpenedOn: typeof t.opened_on === "string" ? t.opened_on : null,
      fromHistory: t.from_history === true,
    });
    if (!decided.owed) {
      log("act_fee_not_owed", { act: job.key.split(":")[0], why: decided.why });
      return;
    }
    return async (tx) => {
      await tx`select worker.fin_act_fee_save(${job.key}, ${decided.cents}, ${decided.rule})`;
      log("act_fee_written", { act: job.key.split(":")[0], rule: decided.rule });
    };
  },

  // An alvará's success fee (FI-046): exito-v1 decides from what arrived and the case's fees.
  "fin.success_fee": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: Record<string, unknown> | null }[]>`
      select worker.fin_success_target(${job.key}::uuid) as t`;
    const t = row?.t;
    if (!t || t.billed === true || !t.opened_on) return;
    const fee = successFee({
      receivedCents: num(t.received_cents),
      successPercent: num(t.success_percent),
      successMinCents: num(t.success_min_cents),
      settlementPercent: t.settlement_percent === null ? null : num(t.settlement_percent),
      settlement: t.settlement === true,
    });
    if (fee.cents <= 0) return;
    return async (tx) => {
      await tx`select worker.fin_success_save(${job.key}::uuid, ${fee.cents}, ${fee.rule})`;
      log("success_fee_written", { fact: job.key, rule: fee.rule });
    };
  },

  // An alvará received makes its release (FI-055): all of it in the database, by the path chosen.
  "fin.release_received":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ id: string | null }[]>`select worker.fin_release_received(${job.key}::uuid) as id`;
      if (row?.id) log("release_made", { fact: job.key, release: row.id });
    },

  // A release split (FI-056, FI-057): repasse-v1 computes the parts, payoutDueOn the day each is owed by the court's
  // calendar, and exito-v1 the alvará's success fee, written first where it was not, so what the firm keeps settles it.
  "fin.split_release": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: SplitTarget | null }[]>`select worker.fin_split_target(${job.key}::uuid) as t`;
    const t = row?.t;
    if (!t || t.claimants.length === 0) {
      if (t) log("release_no_claimants", { release: job.key });
      return;
    }
    const payout = splitPayout({
      receivedCents: num(t.received_cents),
      claimants: t.claimants,
      successPercent: num(t.success_percent),
      successMinCents: num(t.success_min_cents),
      settlementPercent: t.settlement_percent === null ? null : num(t.settlement_percent),
      settlement: t.settlement,
      feesAuthorized: t.fees_authorized,
      costsCents: num(t.costs_cents),
    });
    const dueOn = payoutDueOn(t.received_on, t.transfer_days, new Set(t.closed));
    const success =
      t.opened_on && !t.success_billed
        ? successFee({
            receivedCents: num(t.received_cents),
            successPercent: num(t.success_percent),
            successMinCents: num(t.success_min_cents),
            settlementPercent: t.settlement_percent === null ? null : num(t.settlement_percent),
            settlement: t.settlement,
          })
        : null;
    return async (tx) => {
      const [saved] = await tx<{ n: number }[]>`
        select worker.fin_split_save(${job.key}::uuid, ${payout.rule}, ${tx.json(payout.shares as never)}::jsonb,
          ${dueOn}::date, ${success?.cents ?? 0}, ${success?.rule ?? null}) as n`;
      log("release_split", { release: job.key, parts: saved?.n ?? 0, rule: payout.rule, path: t.path });
    };
  },

  // The fee terms of the firm's own contract (FI-042): the model's text as the firm wrote it, the task's answer checked
  // value by value against the contract's words (readFeeTermsOutput), and only what the words say kept. A failure
  // another try could fix tries again while the job has tries; otherwise the reading fails with its code, and the
  // books offer to read again. Nothing of the contract reaches a log.
  "fin.fee_terms_read": async (ctx) => {
    const org = ctx.job.key;
    const [row] = await ctx.sql<
      { t: FeeReadingTarget | null }[]
    >`select worker.fee_terms_read_target(${org}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const briefing = contractBriefing(target.name, target.body);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: FEE_TERMS_TASK,
      // What is hashed for the record: the model and the hash of its text, never the text.
      input: { modelo: target.model_id, texto: target.hash },
      messages: [{ role: "user", content: briefing }],
      subjectType: "model",
      subjectId: target.model_id,
      requestedBy: target.asked_by,
    });
    if (result.kind === "failed" && result.retry && !lastTry(ctx.job)) throw new Error(result.code);
    const finished = result.kind === "finished" || result.kind === "replayed";
    // An answer held for a person or only watched fills nothing: the person types the terms.
    const read = finished && !result.approval && !result.shadow ? readFeeTermsOutput(result.output, target.body) : null;
    const runId = "runId" in result ? result.runId : null;
    const status = read ? (read.isContract ? "read" : "not_contract") : "failed";
    const code = result.kind === "refused" || result.kind === "failed" ? result.code : read ? null : "output_held";
    return async (tx) => {
      const [done] = await tx<{ outcome: string }[]>`
        select worker.fee_terms_read_done(${org}::uuid, ${runId}::uuid, ${target.hash}, ${status}, ${code},
          ${tx.json((read?.fees ?? {}) as never)}::jsonb, ${read?.read ?? []}::text[], ${read?.dropped ?? []}::text[],
          ${read?.note ?? null}) as outcome`;
      ctx.log("fee_terms_read", { outcome: done?.outcome, code, read: read?.read.length ?? 0 });
    };
  },
};
