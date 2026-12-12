// The client's account in the worker (parity CA-030, CA-031): an audio transcribed by the version of
// caso.relato.transcricao (a provider that hears audio), and the order of the case's facts written by
// caso.relato.cronologia from every account ready, under the firm's decision chronology (OneJur alone, a share checked,
// or a person checks each). What the model says of a person is the client's own words; the answer is kept as the
// version's schema gives it.
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler } from "../../../infra/worker/types.ts";

export const TRANSCRIBE_TASK = "caso.relato.transcricao";
export const ORDER_TASK = "caso.relato.cronologia";

/** An audio the model hears inline: past this, it waits for a person instead of failing the provider's limit. */
const AUDIO_MOST_BYTES = 20 * 1024 * 1024;

interface TranscribeTarget {
  org_id: string;
  case_id: string;
  bucket: string;
  path: string;
  mime: string;
  bytes: number | string;
  file_state: "reserved" | "stored" | "rejected";
}

interface OrderTarget {
  org_id: string;
  area: string | null;
  case_type: string | null;
  accounts: string[];
  previous: string | null;
  client_note: string | null;
  firm_note: string | null;
  answers: { pergunta: string; resposta: string }[];
}

const transcribed =
  (id: string, outcome: "ready" | "failed", runId: string | null, code: string | null, text: string | null) =>
  async (tx: TransactionSql) => {
    await tx`select worker.account_transcribed(${id}::uuid, ${outcome}, ${runId}::uuid, ${code}, ${text})`;
  };

export const transcribeAccount: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<
    { t: TranscribeTarget | null }[]
  >`select worker.account_transcribe_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 3_000));
  if (target.file_state === "rejected") return transcribed(id, "failed", null, "audio_unread", null);
  if (Number(target.bytes) > AUDIO_MOST_BYTES) return transcribed(id, "failed", null, "audio_too_large", null);
  const read = await objectReader(target.bucket).read(target.path, ctx.signal);
  if (!read.ok && read.code === "not_found") return transcribed(id, "failed", null, "file_missing", null);
  if (!read.ok) throw storeFailure(read.code);
  const result = await runForJob(ctx, {
    orgId: target.org_id,
    task: TRANSCRIBE_TASK,
    input: { audio: id },
    messages: [
      {
        role: "user",
        content: "Transcreva o áudio.",
        attachments: [{ kind: "audio", mime: target.mime, dataBase64: Buffer.from(read.bytes).toString("base64") }],
      },
    ],
    subjectType: "account",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") {
    return transcribed(id, "failed", "runId" in result ? result.runId : null, result.code, null);
  }
  const text = typeof result.output.texto === "string" ? result.output.texto.trim() : "";
  if (!text) return transcribed(id, "failed", result.runId, "answer_unreadable", null);
  ctx.log("account_transcribed", { account: id, chars: text.length });
  return transcribed(id, "ready", result.runId, null, text);
};

/** What the model is told of a case to put its facts in order: the case, the accounts, and what came after them. */
export function orderBriefing(target: OrderTarget): string {
  const parts = [
    `Área do caso: ${target.area ?? "não dita"}.`,
    target.case_type ? `Tipo do caso: ${target.case_type}.` : null,
    "",
    "Relato do cliente:",
    target.accounts
      .map((text, index) => (target.accounts.length > 1 ? `Relato ${index + 1}:\n${text}` : text))
      .join("\n\n"),
  ];
  if (target.answers.length > 0) {
    parts.push("", "Respostas do cliente ao que faltava:");
    for (const answer of target.answers) parts.push(`Pergunta: ${answer.pergunta}`, `Resposta: ${answer.resposta}`);
  }
  if (target.previous && target.client_note) {
    parts.push(
      "",
      "Cronologia anterior:",
      target.previous,
      "",
      "O que o cliente disse estar errado nela:",
      target.client_note,
    );
  }
  if (target.previous && target.firm_note) {
    parts.push(
      "",
      "Proposta anterior, devolvida pelo escritório:",
      target.previous,
      "",
      "O que o escritório pediu para mudar:",
      target.firm_note,
    );
  }
  return parts.filter((part) => part !== null).join("\n");
}

const ordered =
  (
    caseId: string,
    outcome: "ready" | "to_approve" | "failed",
    runId: string | null,
    approval: string | null,
    code: string | null,
    answer: Record<string, unknown> | null,
  ) =>
  async (tx: TransactionSql) => {
    await tx`select worker.account_ordered(${caseId}::uuid, ${outcome}, ${runId}::uuid, ${approval}::uuid, ${code},
      ${answer === null ? null : tx.json(answer as never)}::jsonb)`;
  };

export const orderAccount: Handler = async (ctx) => {
  const caseId = ctx.job.key;
  const [row] = await ctx.sql<{ t: OrderTarget | null }[]>`select worker.account_order_target(${caseId}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  if (target.accounts.length === 0) return ordered(caseId, "failed", null, null, "no_account_ready", null);
  const result = await runForJob(ctx, {
    orgId: target.org_id,
    task: ORDER_TASK,
    input: {
      case: caseId,
      accounts: target.accounts,
      answers: target.answers,
      client_note: target.client_note,
      firm_note: target.firm_note,
    },
    messages: [{ role: "user", content: orderBriefing(target) }],
    subjectType: "case",
    subjectId: caseId,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") {
    return ordered(caseId, "failed", "runId" in result ? result.runId : null, null, result.code, null);
  }
  const chronology = typeof result.output.cronologia === "string" ? result.output.cronologia.trim() : "";
  if (!chronology) return ordered(caseId, "failed", result.runId, null, "answer_unreadable", null);
  const held = Boolean(result.approval) || Boolean(result.shadow);
  ctx.log("account_ordered", {
    case: caseId,
    held,
    missing: Array.isArray(result.output.faltam) ? result.output.faltam.length : 0,
  });
  return ordered(caseId, held ? "to_approve" : "ready", result.runId, result.approval ?? null, null, result.output);
};

export const accountDecided: Handler =
  async ({ job, log }) =>
  async (tx) => {
    const [row] = await tx<{ s: string }[]>`select worker.account_order_decided(${job.key}::uuid) as s`;
    log("account_order_decided", { outcome: row?.s ?? null });
  };
