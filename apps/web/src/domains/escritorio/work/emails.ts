// The e-mails of the firm's own subscription (parity ID-050), to each person who manages the firm account: the plan
// active once its first charge is paid (with Pix nobody of the firm is on the page then), and the subscription ended,
// with why and what the firm has after it. Each renderer reads the subscription, the person and the plan the firm has
// now (worker.billing_mail_facts): a person who no longer manages the firm is written nothing. With no address of the
// app (APP_ORIGIN) the e-mail goes without its button, since it says what happened by itself.
import { fill } from "../../../infra/catalog.ts";
import type { EmailRenderer, NoticeRow } from "../../../infra/notices.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { day, lastDay, money } from "../views/words.ts";

interface MailFacts {
  email: string;
  firm_name: string;
  status: string;
  plan_name: string;
  cycle: string;
  next_day: Date | string | null;
  next_cents: number;
  ended_at: Date | null;
  now_plan: string | null;
  now_source: "founding" | "courtesy" | "subscription" | null;
  now_until: Date | null;
}

const CAUSES = ["requested", "payment", "ended"] as const;

const text = (key: string, values?: Readonly<Record<string, string | number>>): string => {
  const value = (messages as Record<string, string>)[key];
  if (value === undefined) throw new Error(`catalog_key_missing:${key}`);
  return fill(value, values);
};

/** A date column as postgres.js gives it (a Date at midnight UTC), or a text day, as YYYY-MM-DD. */
const calendarDay = (value: Date | string): string =>
  value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);

async function factsOf(sql: Parameters<EmailRenderer>[0]["sql"], notice: NoticeRow): Promise<MailFacts | null> {
  const [facts] = await sql<MailFacts[]>`
    select * from worker.billing_mail_facts(${notice.subject_id}::uuid, ${notice.recipient}::uuid)`;
  return facts ?? null;
}

const origin = () => process.env.APP_ORIGIN?.replace(/\/+$/u, "") || null;

/** What the firm has after the end: the paid time still running, a courtesy, or the floor. */
function afterEnd(facts: MailFacts): string | null {
  if (!facts.now_plan) return null;
  if (facts.now_source === "subscription" && facts.now_until) {
    return text("email.ended.now_paid", { plan: facts.now_plan, day: lastDay(facts.now_until.toISOString()) });
  }
  if (facts.now_source === "courtesy") {
    return facts.now_until
      ? text("email.ended.now_courtesy", { plan: facts.now_plan, day: lastDay(facts.now_until.toISOString()) })
      : text("email.ended.now_courtesy_open", { plan: facts.now_plan });
  }
  return text("email.ended.now_floor", { plan: facts.now_plan });
}

export const emails: Record<string, EmailRenderer> = {
  "billing.subscription_active": async ({ sql, notice }) => {
    const facts = await factsOf(sql, notice);
    if (!facts) return null;
    const values = { plan: facts.plan_name, firm: facts.firm_name };
    const app = origin();
    return {
      to: [facts.email],
      subject: text("email.active.subject", values),
      content: {
        preview: text("email.active.preview", values),
        heading: text("email.active.heading", values),
        paragraphs: [
          text("email.active.body", values),
          ...(facts.next_day
            ? [text("email.active.next", { value: money(facts.next_cents), day: day(calendarDay(facts.next_day)) })]
            : []),
        ],
        ...(app ? { action: { label: text("email.active.action"), href: `${app}/settings/plano` } } : {}),
        notes: [text("email.active.note")],
      },
    };
  },

  "billing.subscription_ended": async ({ sql, notice }) => {
    const cause = CAUSES.find((c) => c === notice.params.cause);
    if (!cause) return null;
    const facts = await factsOf(sql, notice);
    if (!facts || facts.status !== "canceled" || !facts.ended_at) return null;
    const values = { plan: facts.plan_name, firm: facts.firm_name };
    const after = afterEnd(facts);
    const app = origin();
    return {
      to: [facts.email],
      subject: text("email.ended.subject", values),
      content: {
        preview: text("email.ended.preview", values),
        heading: text("email.ended.heading", values),
        paragraphs: [
          text(`email.ended.${cause}`, { firm: facts.firm_name, day: day(facts.ended_at.toISOString()) }),
          ...(after ? [after] : []),
        ],
        ...(app ? { action: { label: text("email.ended.action"), href: `${app}/assinatura` } } : {}),
        notes: [text("email.ended.note")],
      },
    };
  },
};
