import { layout } from "@onejur/email";
import type { TransactionSql } from "postgres";
import { emailLogo, emailSender, emailSimulated } from "../../../infra/email.ts";
import { noticeKey, type NoticeRow } from "../../../infra/notices.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { emailRenderers } from "../../../infra/worker/emails.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";

const done =
  (id: string, state: "sent" | "failed" | "skipped" | "unconfirmed", reason: string | null) =>
  async (tx: TransactionSql) => {
    await tx`select worker.notice_done(${id}, ${state}, ${reason})`;
  };

const TAG_VALUE = /[^A-Za-z0-9_-]/gu;

export const handlers: Record<string, Handler> = {
  // The worker's own look at the platform (parity OP-052): each condition past its line becomes an alert, told by the
  // tick once per condition and hour. Its own silence and a database that does not answer are the watch's (/api/vigia).
  "ops.health_probe":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ found: Record<string, unknown> }[]>`select worker.health_check() as found`;
      if (row && Object.keys(row.found).length > 0) log("health", row.found);
    },

  // The hourly net (docs/PLANO.md 4.5): the schedule's run fans out one job per kind by event, and each asks its own
  // set query in the transaction that ends it. What it enqueued is logged; the operator hears of it by the alert.
  "ops.reconcile":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ count: number }[]>`select worker.reconcile(${job.key}) as count`;
      if (job.key && row?.count) log("reconciled", { kind: job.key, count: row.count });
    },

  // The months of the partitioned tables, made ahead and dropped past their keep.
  "ops.partitions":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ months: { created: number; dropped: number } }[]>`select worker.partitions() as months`;
      if (row && (row.months.created || row.months.dropped)) log("partitions", row.months);
    },

  // What is kept past its term leaves, a class a job (parity OP-042); the operator sees each sweep in the console.
  "ops.retention":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ count: number }[]>`select worker.retention(${job.key}) as count`;
      if (job.key && row?.count) log("retention", { class: job.key, count: row.count });
    },

  // The usage events of the last days of Brasília, folded into the summary the operator reads (parity OP-035).
  "analytics.usage_rollup":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ lines: number }[]>`select worker.usage_rollup() as lines`;
      if (row) log("usage_rolled_up", { lines: row.lines });
    },

  // The hourly check of the attention, fanned out the same way: each kind's rows against its predicate.
  "ops.attention_reconcile":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ count: number }[]>`select worker.attention_reconcile(${job.key}) as count`;
      if (job.key && row?.count) log("attention_reconciled", { kind: job.key, count: row.count });
    },

  // Reserve, then send, once (docs/PLANO.md 4.5): the notice is marked 'sending' before the provider is called, and a
  // retry of this job sends it again under the same key, which the provider keeps to one e-mail. A refusal fails the
  // notice; a key seen with another message leaves it unconfirmed; what the provider did not say is tried again.
  "ops.email_send": async ({ job, sql, signal, log }) => {
    const [notice] = await sql<NoticeRow[]>`
      select id, org_id, kind, channel, subject_type, subject_id, recipient, occurrence, params, reserved_at
      from worker.notice_sending(${job.key}, ${job.attempts > 1})`;
    if (!notice) return; // sent, failed, skipped or unconfirmed already: nothing more to do
    if (notice.channel !== "email") throw new PermanentError("notice_not_email");
    const render = emailRenderers()[notice.kind];
    const rendered = render ? await render({ sql, notice }) : null;
    if (!rendered) return done(notice.id, "skipped", render ? "nothing_to_send" : "no_renderer");
    const { html, text } = layout(rendered.content, { logo: emailLogo() });
    const outcome = await emailSender().send(
      {
        to: rendered.to,
        subject: rendered.subject,
        html,
        text,
        ...(rendered.headers ? { headers: rendered.headers } : {}),
        tags: [{ name: "kind", value: notice.kind.replace(TAG_VALUE, "_") }],
        idempotencyKey: noticeKey(notice),
      },
      signal,
    );
    switch (outcome.kind) {
      case "sent":
        log("email_sent", { kind: notice.kind, notice: notice.id, simulated: emailSimulated() });
        return done(notice.id, "sent", emailSimulated() ? "simulated" : null);
      case "refused":
        log("email_refused", { kind: notice.kind, notice: notice.id, code: outcome.code });
        return done(notice.id, "failed", outcome.code);
      case "seen":
        return done(notice.id, "unconfirmed", outcome.code);
      case "retry":
        throw Object.assign(new Error(outcome.code), { code: outcome.code });
    }
  },

  // Bytes are removed only when no reserved or stored row names their path, whatever job asked (rule of CA-056: a
  // record never stays without its bytes).
  "ops.storage_remove": async ({ job, sql, signal, log }) => {
    const { bucket, path } = job.payload as { bucket?: unknown; path?: unknown };
    if (typeof bucket !== "string" || typeof path !== "string") throw new PermanentError("payload_invalid");
    const [row] = await sql<
      { paths: string[] }[]
    >`select worker.storage_removable(${bucket}, ${[path]}::text[]) as paths`;
    const paths = row?.paths ?? [];
    if (paths.length === 0) return;
    const removed = await objectReader(bucket).remove(paths, signal);
    if (!removed.ok) throw storeFailure(removed.code);
    log("storage_removed", { bucket, asked: paths.length, removed: removed.removed.length });
  },
};
