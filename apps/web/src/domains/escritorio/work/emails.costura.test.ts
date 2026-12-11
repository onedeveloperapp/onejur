// The e-mails of the firm's subscription (parity ID-050), written against the embedded database: the notices are
// reserved by the database's own function and each renderer reads them as the worker does (the role app_worker). The
// plan active says the plan, the firm and the next charge; the end says why, and what the firm has after it (the
// floor, a courtesy with its last day, or the paid time still running); a person who no longer manages the firm, or an
// end not written yet, gets nothing; with no address of the app there is no button.
import { randomUUID } from "node:crypto";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { NoticeRow } from "../../../infra/notices.ts";
import { emails } from "./emails.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the e-mails of the subscription", () => {
  let admin: Sql;
  let work: Sql;
  const tag = randomUUID().slice(0, 8);
  const plan = `avisos_${tag.replace(/-/gu, "")}`;
  const owner = randomUUID();
  const member = randomUUID();
  let firm = "";

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {}, ...asWorker });
    for (const [id, who] of [
      [owner, "titular"],
      [member, "membro"],
    ] as const) {
      await admin`insert into auth.users (id, email, aud, role, created_at, updated_at, email_confirmed_at)
        values (${id}, ${`${who}.${tag}@exemplo.test`}, 'authenticated', 'authenticated', now(), now(), now())`;
    }
    const [row] = await admin<{ id: string }[]>`
      insert into core.firms (name, created_by) values ('Escritório Exemplo', ${owner}) returning id`;
    firm = row!.id;
    await admin`insert into core.memberships (org_id, user_id, role, firm_function) values
      (${firm}, ${owner}, 'owner', 'socio'), (${firm}, ${member}, 'member', 'advogado')`;
    await admin`insert into core.firm_entitlements (org_id, plan_key, source, limits)
      values (${firm}, 'cortesia', 'founding', '{}'::jsonb)`;
    await admin`insert into billing.plans (key, name, monthly_cents, on_sale, limits, position)
      values (${plan}, 'Banca', 49900, true, '{}'::jsonb, 90)`;
  });
  afterEach(() => {
    delete process.env.APP_ORIGIN;
  });
  afterAll(async () => {
    await admin`delete from core.firms where id = ${firm}`;
    await admin`delete from billing.plans where key = ${plan}`;
    await admin`delete from auth.users where id in ${admin([owner, member])}`;
    await work.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  /** A subscription of the firm, as the worker leaves it. */
  async function subscription(status: "active" | "canceled", paidThrough: string): Promise<string> {
    const [row] = await admin<{ id: string }[]>`
      insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider,
                                         provider_subscription_id, first_due, paid_through, ended_at)
      values (${firm}, ${plan}, 'monthly', 'pix', 49900, ${status}, 'fake', ${`sub_${randomUUID()}`},
              '2099-03-10', ${paidThrough}, ${status === "canceled" ? new Date("2099-04-02T15:00:00Z") : null})
      returning id`;
    return row!.id;
  }

  async function reserved(kind: string, sub: string, params: object = {}): Promise<NoticeRow[]> {
    await admin`select private.billing_mail(${kind}, ${sub}::uuid, ${admin.json(params as never)})`;
    return admin<NoticeRow[]>`
      select id, org_id, kind, channel, subject_type, subject_id, recipient, occurrence, params, reserved_at
      from ops.outbound_notices where kind = ${kind} and subject_id = ${sub} order by recipient`;
  }

  it("writes the plan active to who manages the firm, with the next charge and the way to the page", async () => {
    process.env.APP_ORIGIN = "https://app.exemplo.test/";
    const sub = await subscription("active", "2099-04-10");
    const notices = await reserved("billing.subscription_active", sub);
    expect(notices.map((n) => n.recipient)).toEqual([owner]);
    const mail = await emails["billing.subscription_active"]!({ sql: work, notice: notices[0]! });
    expect(mail?.to).toEqual([`titular.${tag}@exemplo.test`]);
    expect(mail?.subject).toBe("Pagamento confirmado: plano Banca");
    expect(mail?.content.paragraphs).toEqual([
      "O pagamento da assinatura do escritório Escritório Exemplo foi confirmado, e o plano Banca já vale para toda a equipe.",
      "A próxima cobrança, de R$ 499,00, é em 10/04/2099.",
    ]);
    expect(mail?.content.action).toEqual({
      label: "Abrir Plano e pagamentos",
      href: "https://app.exemplo.test/settings/plano",
    });

    delete process.env.APP_ORIGIN;
    const plain = await emails["billing.subscription_active"]!({ sql: work, notice: notices[0]! });
    expect(plain?.content.action).toBeUndefined();

    const forMember = { ...notices[0]!, recipient: member };
    expect(await emails["billing.subscription_active"]!({ sql: work, notice: forMember })).toBeNull();
  });

  it("writes the end with its cause and what the firm has after it", async () => {
    process.env.APP_ORIGIN = "https://app.exemplo.test";
    const sub = await subscription("canceled", "2026-01-10");
    const [notice] = await reserved("billing.subscription_ended", sub, { cause: "payment" });
    const floor = await emails["billing.subscription_ended"]!({ sql: work, notice: notice! });
    expect(floor?.subject).toBe("Assinatura encerrada: plano Banca");
    expect(floor?.content.paragraphs).toEqual([
      "A assinatura do escritório Escritório Exemplo terminou em 02/04/2099 porque o pagamento atrasado não chegou.",
      "O escritório volta ao plano Cortesia, com os limites dele.",
    ]);
    expect(floor?.content.action?.href).toBe("https://app.exemplo.test/assinatura");

    await admin`update core.firm_entitlements set plan_key = ${plan}, source = 'courtesy',
      valid_until = '2099-05-01 03:00:00+00' where org_id = ${firm}`;
    const courtesy = await emails["billing.subscription_ended"]!({
      sql: work,
      notice: { ...notice!, params: { cause: "requested" } },
    });
    expect(courtesy?.content.paragraphs).toEqual([
      "A assinatura do escritório Escritório Exemplo terminou em 02/04/2099, como foi pedido.",
      "O escritório segue no plano Banca por uma cortesia do OneJur, até 30/04/2099.",
    ]);

    await admin`update core.firm_entitlements set source = 'subscription' where org_id = ${firm}`;
    const paid = await emails["billing.subscription_ended"]!({
      sql: work,
      notice: { ...notice!, params: { cause: "ended" } },
    });
    expect(paid?.content.paragraphs).toEqual([
      "A assinatura do escritório Escritório Exemplo terminou em 02/04/2099.",
      "O plano Banca segue valendo até 30/04/2099, o fim do período já pago.",
    ]);

    expect(await emails["billing.subscription_ended"]!({ sql: work, notice: { ...notice!, params: {} } })).toBeNull();
    await admin`update core.firm_entitlements set plan_key = 'cortesia', source = 'founding', valid_until = null
      where org_id = ${firm}`;
  });

  it("writes no end while the subscription has not ended", async () => {
    const [live] = await admin<{ id: string }[]>`
      select id from billing.subscriptions where org_id = ${firm} and status = 'active'`;
    const sub = live!.id;
    const [notice] = await reserved("billing.subscription_ended", sub, { cause: "requested" });
    expect(await emails["billing.subscription_ended"]!({ sql: work, notice: notice! })).toBeNull();
  });
});
