// The AI layer's handlers (docs/PLANO.md 4.7): the provider's check, the retention of answers, the quota's lines, the
// executor's check the operator asked for and the reading of a document a person sent to start a registration.
import { docxText } from "@onejur/documents/docx-text";
import { readingBriefing, readingOf, READING_TASK, WORD_READINGS, type Reading } from "@onejur/rules/reading";
import { aiProvider, runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, PermanentError, type Handler } from "../../../infra/worker/types.ts";
import type { TransactionSql } from "postgres";

const PROVIDERS = new Set(["anthropic", "gemini"]);

export const handlers: Record<string, Handler> = {
  "ai.provider_check": async ({ job, sql, signal, log }) => {
    const name = job.key;
    if (!PROVIDERS.has(name)) throw new PermanentError("provider_unknown");
    const [row] = await sql<{ t: { down: boolean; model: string | null } }[]>`
      select worker.ai_provider_target(${name}) as t`;
    const target = row?.t;
    // Up already (another check answered first), or nothing in force to ask with: the mark comes down with no call.
    if (!target?.down) return;
    const provider = aiProvider(name as "anthropic" | "gemini");
    const answer = !target.model
      ? ({ ok: true } as const)
      : provider
        ? await provider.check(target.model, signal)
        : ({ ok: false, code: "provider_not_configured" } as const);
    return async (tx) => {
      const [state] = await tx<{ s: string }[]>`
        select worker.ai_provider_checked(${name}, ${answer.ok}, ${answer.ok ? null : answer.code}) as s`;
      log("ai_provider", { provider: name, state: state?.s, code: answer.ok ? null : answer.code });
    };
  },

  "ai.output_retention":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ n: number }[]>`select worker.ai_output_retention() as n`;
      if (row?.n) log("ai_outputs_dropped", { count: row.n });
    },

  "ai.quota_lines":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ n: number }[]>`select worker.ai_quota_lines() as n`;
      if (row?.n) log("ai_quota_lines_closed", { count: row.n });
    },

  // The whole path in the firm the row names, with a fixed phrase that carries the check's id (so it is never a replay
  // of the last one) and nothing of a client. A refusal or a failure is what came of the check, never a retry.
  "ai.check": async (ctx) => {
    const check = ctx.job.key;
    const [row] = await ctx.sql<{ t: { org_id: string } | null }[]>`
      select worker.ai_check_target(${check}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: "plataforma.verificacao",
      input: { verificacao: check, pergunta: "Verificação técnica do executor do OneJur." },
      subjectType: "ai_check",
      subjectId: check,
      // The platform's run, never a request of the firm's: the operator who asked belongs to no firm, and the reserve
      // refuses a requester from another one. Who asked stays on ai.checks and in the trail.
      requestedBy: null,
    });
    const ok = result.kind === "finished" || result.kind === "replayed";
    const runId = "runId" in result ? result.runId : null;
    const code = result.kind === "refused" || result.kind === "failed" ? result.code : null;
    return async (tx) => {
      await tx`select worker.ai_check_done(${check}::uuid, ${runId}::uuid, ${ok}, ${code})`;
      ctx.log("ai_check", { outcome: ok ? "done" : "failed", code });
    };
  },

  // The file's bytes go to the model attached, with only what the document was said to be; the input that is hashed
  // is the kind and the file's hash, so the same file read again is the same run (nothing paid twice). What the model
  // answered is read by the rule of its kind, and only what passes the form's checks is kept. A file still being
  // measured waits a few seconds; one rejected, missing or too large for the model ends the reading with its code.
  "ai.document_read": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: ReadTarget | null }[]>`select worker.document_read_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const finish =
      (ok: boolean, code: string | null, runId: string | null, result: unknown) => async (tx: TransactionSql) => {
        await tx`select worker.document_read_done(${id}::uuid, ${runId}::uuid, ${ok}, ${code}, ${
          result === null ? null : tx.json(result as never)
        }::jsonb)`;
        ctx.log("document_read", { outcome: ok ? "done" : "failed", reading: target.reading, code });
      };
    if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 3_000));
    if (target.file_state === "rejected") return finish(false, target.file_rejected ?? "file_rejected", null, null);
    const reading = target.reading;
    const word = WORD_READINGS.includes(reading) && target.mime === DOCX;
    const kind = word ? null : ATTACHMENT_KIND[target.mime];
    if (!kind && !word) return finish(false, "file_not_readable", null, null);
    if (kind === "image" && Number(target.bytes) > IMAGE_MOST_BYTES)
      return finish(false, "image_too_large", null, null);
    const read = await objectReader(target.bucket).read(target.path, ctx.signal);
    if (!read.ok && read.code === "not_found") return finish(false, "file_missing", null, null);
    if (!read.ok) throw storeFailure(read.code);

    // A Word document goes as its words, which the model's answer is then checked against.
    const words = word ? docxText(read.bytes) : null;
    if (word && !words) return finish(false, "file_not_readable", null, null);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: READING_TASK[reading],
      input: { leitura: reading, arquivo: target.sha256 },
      messages: [
        {
          role: "user",
          content: readingBriefing(reading, target.firm, words, target.context),
          ...(kind
            ? { attachments: [{ kind, mime: target.mime, dataBase64: Buffer.from(read.bytes).toString("base64") }] }
            : {}),
        },
      ],
      subjectType: "document_read",
      subjectId: id,
      requestedBy: target.requested_by,
    });
    if (result.kind === "finished" || result.kind === "replayed") {
      // An answer that waits for a person or only watches is not this reading's: the reading tells nothing then.
      if (result.approval || result.shadow) return finish(false, "reading_held", result.runId, null);
      return finish(
        true,
        null,
        result.runId,
        readingOf(reading, result.output, todayInBrasilia(), words, target.context),
      );
    }
    return finish(false, result.code, "runId" in result ? result.runId : null, null);
  },
};

interface ReadTarget {
  org_id: string;
  reading: Reading;
  /** What a document of the books is read for (F10): the way of the money and the chart's categories. */
  context: unknown;
  requested_by: string | null;
  /** The firm's name, which a paper of it is read against. */
  firm: string;
  file_state: "reserved" | "stored" | "rejected";
  file_rejected: string | null;
  bucket: string;
  path: string;
  mime: string;
  bytes: number | string;
  sha256: string | null;
}

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** What the model reads of each type a reading takes (the purpose `reading`). */
const ATTACHMENT_KIND: Record<string, "image" | "document"> = {
  "application/pdf": "document",
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
};

/** The largest image the model takes (Anthropic's 5 MB); the form makes a photo smaller before sending it. */
const IMAGE_MOST_BYTES = 5 * 1024 * 1024;

/** Today in Brasília, as YYYY-MM-DD: a birth or a payment is never after it. */
const todayInBrasilia = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
