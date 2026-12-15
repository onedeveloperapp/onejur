// The handlers of the books' part "relatorios" (docs/PLANO.md 4.5, F10): joined by handlers.ts. OneJur's closing of
// the month before on the 25th (the rule fechamento-do-mes-v1 decides, the database closes and keeps the rule's
// version), the books' nightly check, and the accountant's package by e-mail (reserve, then send, once, with the
// workbook written here and kept nowhere).
import { XLSX_TYPE, writeWorkbook } from "@onejur/documents/xlsx-write";
import { layout } from "@onejur/email";
import {
  CLOSING_RULE,
  monthOneCloses,
  nextClosingRun,
  oneCloses,
  type MonthCandidate,
} from "@onejur/rules/fechamento-do-mes";
import type { TransactionSql } from "postgres";
import { emailLogo, emailSender, emailSimulated } from "../../../infra/email.ts";
import { noticeKey, type NoticeRow } from "../../../infra/notices.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { accountantPackage, packageFileName, readPackage } from "../views/relatorios.ts";
import { monthSaid, packageWords } from "../views/relatorios-words.ts";
import { t } from "../views/words.ts";

/** Today in Brasília, as YYYY-MM-DD. */
const todayInBrasilia = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);

const whole = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** The candidates the database read, as the rule reads them; anything malformed is left out. */
function candidatesOf(raw: unknown, month: string): (MonthCandidate & { orgId: string })[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row) => {
    const value = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;
    const check = (typeof value.check === "object" && value.check !== null ? value.check : {}) as Record<
      string,
      unknown
    >;
    if (typeof value.org_id !== "string") return [];
    return [
      {
        orgId: value.org_id,
        month,
        openedOn: typeof value.opened_on === "string" ? value.opened_on.slice(0, 10) : null,
        touched: value.touched === true,
        check: { lines: whole(check.lines), accounts: whole(check.accounts), apart: whole(check.apart) },
      },
    ];
  });
}

const done =
  (id: string, state: "sent" | "failed" | "skipped" | "unconfirmed", reason: string | null) =>
  async (tx: TransactionSql) => {
    await tx`select worker.finance_package_done(${id}::bigint, ${state}, ${reason})`;
  };

export const handlers: Record<string, Handler> = {
  // OneJur closes, from the 25th on, the month before of every firm whose list is green and whose month nobody closed
  // or reopened; the database checks the list again under the books' lock. The next run is set on the 25th again.
  "fin.close_months": async ({ sql, log }) => {
    const now = new Date();
    const today = todayInBrasilia(now);
    const next = nextClosingRun(now);
    const month = monthOneCloses(today);
    if (!month) {
      return async (tx) => {
        await tx`select worker.finance_closing_next(${next.toISOString()}::timestamptz)`;
      };
    }
    const [row] = await sql<{ c: unknown }[]>`select worker.finance_close_candidates(${month}::date) as c`;
    const candidates = candidatesOf(row?.c, month);
    const closing = candidates.filter((candidate) => oneCloses(candidate, today));
    return async (tx) => {
      let closed = 0;
      for (const candidate of closing) {
        const [answer] = await tx<{ ok: boolean }[]>`
          select worker.finance_close_month(${candidate.orgId}::uuid, ${month}::date, ${CLOSING_RULE}) as ok`;
        if (answer?.ok) closed += 1;
      }
      await tx`select worker.finance_closing_next(${next.toISOString()}::timestamptz)`;
      log("months_closed", { month, firms: candidates.length, closed });
    };
  },

  // The books' nightly check: the accounts' state and the people's client state written again, drift counted.
  "fin.reconcile":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ r: { accounts: number; drifted: number; people: number } }[]>`
        select worker.finance_reconcile() as r`;
      if (row) log("finance_reconciled", row.r);
    },

  // The package of a month to the firm's accountant: marked sending before the provider is called, so a retry sends it
  // again under the same key, which the provider keeps to one e-mail. The workbook is the download's (the same pure
  // writer), written here from the books as they are now, attached, and kept nowhere. The reply goes to who sent it.
  "fin.accountant_package": async ({ job, sql, signal, log }) => {
    const [notice] = await sql<NoticeRow[]>`
      select id, org_id, kind, channel, subject_type, subject_id, recipient, occurrence, params, reserved_at
      from worker.notice_sending(${job.key}::bigint, ${job.attempts > 1})`;
    if (!notice) return; // sent, failed, skipped or unconfirmed already
    if (notice.channel !== "email" || notice.kind !== "fin.accountant_package") {
      throw new PermanentError("notice_not_package");
    }
    const month = typeof notice.params.month === "string" ? notice.params.month : "";
    const sender = typeof notice.params.sender === "string" ? notice.params.sender : null;
    const [row] = await sql<{ d: unknown }[]>`
      select worker.finance_package_read(${notice.org_id}::uuid, ${month}, ${sender}::uuid) as d`;
    const raw = (row?.d ?? null) as Record<string, unknown> | null;
    const data = readPackage(raw);
    if (!data) return done(notice.id, "skipped", "nothing_to_send");
    const said = monthSaid(data.month);
    const bytes = writeWorkbook(accountantPackage(data, packageWords(), said));
    const senderName = typeof raw?.sender_name === "string" && raw.sender_name ? raw.sender_name : null;
    const senderEmail = typeof raw?.sender_email === "string" && raw.sender_email ? raw.sender_email : null;
    const values = { firm: data.firm, month: said, sender: senderName ?? data.firm };
    const { html, text } = layout(
      {
        preview: t("rel.package.email_preview", values),
        heading: t("rel.package.email_heading", values),
        paragraphs: [t("rel.package.email_body", values), t("rel.managerial")],
        notes: [t(senderEmail ? "rel.package.email_reply" : "rel.package.email_note", values)],
      },
      { logo: emailLogo() },
    );
    const outcome = await emailSender().send(
      {
        to: [notice.recipient],
        subject: t("rel.package.email_subject", values),
        html,
        text,
        ...(senderEmail ? { replyTo: senderEmail } : {}),
        tags: [{ name: "kind", value: "fin_accountant_package" }],
        idempotencyKey: noticeKey(notice),
        attachments: [
          {
            filename: packageFileName(t("rel.package.file"), data.month),
            content: Buffer.from(bytes).toString("base64"),
            contentType: XLSX_TYPE,
          },
        ],
      },
      signal,
    );
    switch (outcome.kind) {
      case "sent":
        log("package_sent", { notice: notice.id, simulated: emailSimulated() });
        return done(notice.id, "sent", emailSimulated() ? "simulated" : null);
      case "refused":
        log("package_refused", { notice: notice.id, code: outcome.code });
        return done(notice.id, "failed", outcome.code);
      case "seen":
        return done(notice.id, "unconfirmed", outcome.code);
      case "retry":
        throw Object.assign(new Error(outcome.code), { code: outcome.code });
    }
  },
};
