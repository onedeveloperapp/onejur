// The library's handlers (parity IA-055): the text of a document a firm sent to become a model, its marking, and the
// request forgotten at its instant. The AI never reads an e-mail, a CPF, a CEP or a telephone of the document, nor the
// file's name; what it answers is read by the rule @onejur/rules/modelo-de-documento, which writes the model from the
// firm's own paragraphs and says what still looks like the original case.
import { docxParagraphs } from "@onejur/documents/docx-text";
import type { ModelDocument } from "@onejur/rules/modelos";
import {
  composeModel,
  firmRecordTexts,
  firmTextsOf,
  markingBriefing,
  markingOutcome,
  MARK_TASK,
  modelChecks,
  officeOf,
  ROUNDS,
  saveGate,
  TRANSCRIBE_TASK,
  type FirmRecord,
  type ImportExchange,
} from "@onejur/rules/modelo-de-documento";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler, type JobContext } from "../../../infra/worker/types.ts";
import { kinds } from "./kinds.ts";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** The most characters of a document the marking reads: a petition of a hundred pages is not a model. */
const MOST_CHARS = 150_000;

interface ImportTarget {
  org_id: string;
  status: string;
  source: "docx" | "pdf";
  expected: ModelDocument | null;
  module_key: string | null;
  paragraphs: string[] | null;
  rounds: ImportExchange[];
  file: {
    bucket: string;
    path: string;
    mime: string;
    state: "reserved" | "stored" | "rejected";
    pages: number | null;
    sha256: string | null;
  } | null;
  firm: FirmRecord;
  most_pages: number;
}

const tries = (kind: string) => kinds.find((k) => k.kind === kind)?.maxAttempts ?? 3;

async function target(ctx: JobContext): Promise<ImportTarget | null> {
  const [row] = await ctx.sql<{ t: ImportTarget | null }[]>`
    select worker.model_import_target(${ctx.job.key}::uuid) as t`;
  return row?.t ?? null;
}

/** How long a request waits before asking again for the platform's AI that is not set up. */
const PLATFORM_WAIT_MS = 15 * 60_000;

/**
 * A run that could not answer: tried again while it has tries, else the request fails with why. The platform's AI not
 * set up (no provider, no key) is the platform's wait, never the firm's failure: the request keeps its phase and the
 * job waits without spending its tries (the rule "a platform's failure costs the work nothing"); the provider refusing
 * the platform's account is deferred the same way by runForJob, which also marks it down for the operator.
 */
function failedRun(ctx: JobContext, code: string): string {
  if (code === "provider_not_configured" || code === "provider_missing") {
    throw new DeferError("provider_missing", new Date(Date.now() + PLATFORM_WAIT_MS));
  }
  if (ctx.job.attempts < tries(ctx.job.kind)) throw new Error(`model_import_${code}`);
  return "gave_up";
}

export const handlers: Record<string, Handler> = {
  "docs.model_import_transcribe": async (ctx) => {
    const id = ctx.job.key;
    const t = await target(ctx);
    if (!t || t.status !== "reading") return;
    const done = (paragraphs: string[] | null, failure: string | null) => async (tx: TransactionSql) => {
      const [row] = await tx<{ s: string }[]>`
          select worker.model_import_read(${id}::uuid, ${paragraphs === null ? null : tx.json(paragraphs)}::jsonb,
            ${failure}) as s`;
      ctx.log("model_import_read", { outcome: row?.s, failure });
    };
    if (!t.file) return done(null, "file_missing");
    if (t.file.state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 5_000));
    if (t.file.state === "rejected") return done(null, "file_rejected");
    if (t.file.mime !== DOCX && t.file.mime !== "application/pdf") return done(null, "unreadable");
    if ((t.file.pages ?? 0) > t.most_pages) return done(null, "too_many_pages");
    const read = await objectReader(t.file.bucket).read(t.file.path, ctx.signal);
    if (!read.ok && read.code === "not_found") return done(null, "file_missing");
    if (!read.ok) throw storeFailure(read.code);

    let paragraphs: string[];
    if (t.file.mime === DOCX) {
      const words = docxParagraphs(read.bytes);
      if (words === null) return done(null, "unreadable");
      paragraphs = words;
    } else {
      const result = await runForJob(ctx, {
        orgId: t.org_id,
        task: TRANSCRIBE_TASK,
        input: { arquivo: t.file.sha256 ?? id },
        messages: [
          {
            role: "user",
            content: "Transcreva o documento anexo, parágrafo por parágrafo.",
            attachments: [
              { kind: "document", mime: "application/pdf", dataBase64: Buffer.from(read.bytes).toString("base64") },
            ],
          },
        ],
        subjectType: "model_import",
        subjectId: id,
        requestedBy: null,
      });
      if (result.kind !== "finished" && result.kind !== "replayed") return done(null, failedRun(ctx, result.code));
      if (result.approval || result.shadow) return done(null, "gave_up");
      const output = (result.output ?? {}) as { legivel?: unknown; paragrafos?: unknown };
      if (output.legivel === false) return done(null, "unreadable");
      paragraphs = Array.isArray(output.paragrafos)
        ? output.paragrafos.filter((p): p is string => typeof p === "string")
        : [];
    }
    paragraphs = paragraphs.map((p) => p.trim()).filter(Boolean);
    if (paragraphs.length === 0) return done(null, "empty");
    if (paragraphs.join("\n").length > MOST_CHARS) return done(null, "too_long");
    return done(paragraphs, null);
  },

  "docs.model_import_mark": async (ctx) => {
    const id = ctx.job.key;
    const t = await target(ctx);
    if (!t || t.status !== "marking" || !t.paragraphs) return;
    const paragraphs = t.paragraphs;
    const marked = (outcome: Record<string, unknown>) => async (tx: TransactionSql) => {
      const [row] = await tx<{ s: string }[]>`
        select worker.model_import_marked(${id}::uuid, ${tx.json(outcome as never)}::jsonb) as s`;
      ctx.log("model_import_marked", { outcome: row?.s });
    };
    // The rounds answered; the last one may ask nothing more.
    const exchanges = t.rounds.filter((round) => round.answers.length > 0 || round.questions.length > 0);
    const lastRound = exchanges.length >= ROUNDS;
    const result = await runForJob(ctx, {
      orgId: t.org_id,
      task: MARK_TASK,
      input: { pedido: id, rodada: exchanges.length },
      messages: [
        {
          role: "user",
          content: markingBriefing(paragraphs, { expected: t.expected, exchanges, lastRound, firm: t.firm }),
        },
      ],
      subjectType: "model_import",
      subjectId: id,
      requestedBy: null,
    });
    if (result.kind !== "finished" && result.kind !== "replayed") {
      return marked({ kind: "failed", failure: failedRun(ctx, result.code) });
    }
    if (result.approval || result.shadow) return marked({ kind: "failed", failure: "gave_up" });
    const outcome = markingOutcome(result.output, { paragraphs, expected: t.expected, lastRound });
    if (outcome.kind === "unusable") {
      if (ctx.job.attempts < tries(ctx.job.kind)) throw new Error("model_import_answer_unusable");
      return marked({ kind: "failed", failure: "answer_unusable" });
    }
    if (outcome.kind !== "proposal") return marked(outcome);
    const { proposal } = outcome;
    const body = composeModel(paragraphs, proposal.changes);
    const firmTexts = [...firmTextsOf(paragraphs, proposal), ...firmRecordTexts(t.firm)];
    const checks = modelChecks(body, proposal.people, proposal.document, firmTexts);
    const gate = saveGate({
      body,
      people: proposal.people,
      document: proposal.document,
      notes: proposal.notes,
      firmTexts,
    });
    return marked({
      kind: "proposal",
      proposal,
      body,
      checks,
      save: gate.save,
      reason: gate.save ? null : gate.reason,
      // What the document says of the firm, for its record where the record has nothing (IA-056).
      office: officeOf(proposal, firmTextsOf(paragraphs, proposal)),
    });
  },

  "docs.model_import_expire":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ s: string }[]>`select worker.model_import_expire(${job.key}::uuid) as s`;
      log("model_import_expire", { outcome: row?.s });
    },
};
