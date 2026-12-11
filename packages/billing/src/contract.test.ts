import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readEvent, tokenOk, tokenShapeOk } from "./events.ts";
import { FakeBilling } from "./fake.ts";
import { AsaasBilling, ASAAS_SANDBOX, codeOfAsaas } from "./providers/asaas.ts";
import { packReference, readReference } from "./reference.ts";
import { addCycle, toCents, toReais, type BillingProvider, type Payer, type SubscriptionStart } from "./types.ts";

const FIRM = "00000000-0000-4000-8000-00000000000a";
const OTHER_FIRM = "00000000-0000-4000-8000-00000000000b";
const REFERENCE = packReference({ firmId: FIRM, planKey: "escritorio" });
const PAYER: Payer = {
  firmId: FIRM,
  name: "Escritório de Teste A",
  email: "financeiro@escritorio-a.invalid",
  document: "529.982.247-25",
  phone: "(62) 99999-0000",
};
const start = (customerId: string, more: Partial<SubscriptionStart> = {}): SubscriptionStart => ({
  customerId,
  valueCents: 49_900,
  cycle: "monthly",
  method: "pix",
  firstDue: "2099-03-10",
  description: "OneJur, plano Escritório, mensal",
  reference: REFERENCE,
  ...more,
});

// ---------- what every provider keeps ----------

function contract(make: () => BillingProvider) {
  it("finds the firm's customer instead of making a second one", async () => {
    const provider = make();
    const first = await provider.ensureCustomer(PAYER);
    const again = await provider.ensureCustomer(PAYER);
    assert.ok(first.ok && again.ok);
    assert.equal(again.customerId, first.customerId);
  });

  it("refuses a document that is neither a CPF nor a CNPJ before calling", async () => {
    const provider = make();
    assert.deepEqual(await provider.ensureCustomer({ ...PAYER, document: "123" }), {
      ok: false,
      code: "document_invalid",
    });
  });

  it("starts a subscription with its open charge and, for a Pix, its code", async () => {
    const provider = make();
    const customer = await provider.ensureCustomer(PAYER);
    assert.ok(customer.ok);
    const made = await provider.startSubscription(start(customer.customerId));
    assert.ok(made.ok);
    assert.equal(made.adopted, false);
    assert.equal(made.charge?.status, "pending");
    assert.equal(made.charge?.valueCents, 49_900);
    assert.equal(made.charge?.dueDate, "2099-03-10");
    assert.equal(made.pix?.chargeId, made.charge?.id);
    assert.ok(made.pix?.image && made.pix.copyPaste);
  });

  it("keeps the live subscription of the same reference when the call is repeated", async () => {
    const provider = make();
    const customer = await provider.ensureCustomer(PAYER);
    assert.ok(customer.ok);
    const first = await provider.startSubscription(start(customer.customerId));
    const again = await provider.startSubscription(start(customer.customerId));
    assert.ok(first.ok && again.ok);
    assert.equal(again.subscriptionId, first.subscriptionId);
    assert.equal(again.adopted, true);
  });

  it("changes the value, schedules the end and ends a subscription, an ended one counting as ended", async () => {
    const provider = make();
    const customer = await provider.ensureCustomer(PAYER);
    assert.ok(customer.ok);
    const made = await provider.startSubscription(start(customer.customerId, { method: "credit_card" }));
    assert.ok(made.ok);
    assert.equal(made.pix, null);
    assert.deepEqual(await provider.changeValue(made.subscriptionId, 79_900, "OneJur, plano Banca"), { ok: true });
    assert.deepEqual(await provider.endOn(made.subscriptionId, "2099-04-09"), { ok: true });
    assert.deepEqual(await provider.endOn(made.subscriptionId, null), { ok: true });
    assert.deepEqual(await provider.cancel(made.subscriptionId), { ok: true });
    assert.deepEqual(await provider.cancel(made.subscriptionId), { ok: true });
  });
}

describe("the fake keeps the contract", () => contract(() => new FakeBilling()));

describe("Asaas keeps the contract (its answers as its reference documents them)", () =>
  contract(() => new AsaasBilling({ apiKey: "chave-de-teste", fetch: asaasLike().fetch, pollMs: 0 })));

// ---------- the fake as the provider's stand-in ----------

describe("the fake's provider side", () => {
  it("pays, renews, lets a charge go overdue and refunds, each with the webhook the provider would send", async () => {
    const fake = new FakeBilling();
    const customer = await fake.ensureCustomer(PAYER);
    assert.ok(customer.ok);
    const made = await fake.startSubscription(start(customer.customerId));
    assert.ok(made.ok && made.charge);

    const paid = readEvent(fake.pay(made.charge.id, "2099-03-08"));
    assert.equal(paid?.kind, "paid");
    assert.ok(paid?.kind === "paid");
    assert.equal(paid.subscriptionId, made.subscriptionId);
    assert.equal(paid.cycleStart, "2099-03-10");
    assert.equal(paid.paidOn, "2099-03-08");
    assert.equal(paid.valueCents, 49_900);
    assert.equal(paid.reference, REFERENCE);
    assert.equal(fake.pay(made.charge.id, "2099-03-08"), null);

    const next = fake.renew(made.subscriptionId);
    assert.equal(next?.dueDate, "2099-04-10");
    const open = await fake.openCharge(made.subscriptionId);
    assert.ok(open.ok);
    assert.equal(open.charge?.id, next?.id);
    assert.equal(readEvent(fake.overdue(next!.id))?.kind, "failed");
    assert.equal(readEvent(fake.refund(made.charge.id))?.kind, "reverted");
    assert.equal(readEvent(fake.deleted(made.subscriptionId))?.kind, "canceled");
  });

  it("fails the calls it was told to, one each", async () => {
    const fake = new FakeBilling();
    fake.failNext("unavailable");
    assert.deepEqual(await fake.ensureCustomer(PAYER), { ok: false, code: "unavailable" });
    assert.ok((await fake.ensureCustomer(PAYER)).ok);
  });

  it("refuses a Pix while the account has no key", async () => {
    const fake = new FakeBilling();
    fake.pix = false;
    const customer = await fake.ensureCustomer(PAYER);
    assert.ok(customer.ok);
    assert.equal(await fake.pixAvailable(), false);
    const made = await fake.startSubscription(start(customer.customerId));
    assert.equal(made.ok, false);
  });
});

// ---------- Asaas, request by request ----------

type Scripted = "network" | { status: number; body: unknown };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** What the reference shows Asaas answering (2026-12-10), the names and documents invented. */
const RECORDED = {
  unauthorized: {
    errors: [{ code: "invalid_access_token", description: "A chave de API fornecida é inválida" }],
  },
  invalidValue: { errors: [{ code: "invalid_value", description: "O valor informado é inválido." }] },
  invalidDocument: { errors: [{ code: "invalid_cpfCnpj", description: "O CPF/CNPJ informado é inválido." }] },
  rateLimited: { errors: [{ code: "too_many_requests", description: "Limite de requisições atingido." }] },
  pixQrCode: {
    encodedImage: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    payload: "00020101021226820014br.gov.bcb.pix2560qrpix.invalid/qr/v2/cobv/0000000000005204000053039865802BR6304ABCD",
    expirationDate: "2100-03-10 23:59:59",
    description: null,
  },
};

const payment = (id: string, status: string, dueDate: string, more: Record<string, unknown> = {}) => ({
  object: "payment",
  id,
  customer: "cus_000000000001",
  subscription: "sub_000000000001",
  value: 499,
  billingType: "PIX",
  status,
  dueDate,
  invoiceUrl: `https://sandbox.asaas.com/i/${id.slice(4)}`,
  deleted: false,
  ...more,
});
const page = (data: unknown[]) => ({
  object: "list",
  hasMore: false,
  totalCount: data.length,
  limit: 10,
  offset: 0,
  data,
});

/** A small Asaas in memory, routed as the reference documents its routes, with every request kept. */
function asaasLike() {
  const requests: Array<{ method: string; url: URL; headers: Headers; body: Record<string, unknown> | null }> = [];
  const customers: Array<Record<string, unknown>> = [];
  const subscriptions: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
  let ids = 0;
  const id = (prefix: string) => `${prefix}_${String((ids += 1)).padStart(12, "0")}`;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    requests.push({ method, url, headers: new Headers(init?.headers), body });
    const route = url.pathname.replace(/^\/v3/u, "");
    if (method === "GET" && route === "/customers") {
      const ref = url.searchParams.get("externalReference");
      const doc = url.searchParams.get("cpfCnpj");
      return json(200, page(customers.filter((c) => (ref ? c.externalReference === ref : c.cpfCnpj === doc))));
    }
    if (method === "POST" && route === "/customers") {
      const row = { object: "customer", id: id("cus"), deleted: false, ...body };
      customers.push(row);
      return json(200, row);
    }
    const customer = /^\/customers\/([^/]+)$/u.exec(route);
    if (method === "PUT" && customer) {
      const row = customers.find((c) => c.id === customer[1]);
      return row ? json(200, Object.assign(row, body)) : json(404, { errors: [] });
    }
    if (method === "GET" && route === "/subscriptions")
      return json(200, page(subscriptions.filter((s) => s.customer === url.searchParams.get("customer"))));
    if (method === "POST" && route === "/subscriptions") {
      const row = { object: "subscription", id: id("sub"), status: "ACTIVE", deleted: false, ...body };
      subscriptions.push(row);
      payments.push(
        payment(id("pay"), "PENDING", String(body?.nextDueDate), {
          subscription: row.id,
          value: body?.value,
          billingType: body?.billingType,
        }),
      );
      return json(200, row);
    }
    const one = /^\/subscriptions\/([^/]+)(\/payments)?$/u.exec(route);
    if (one) {
      const row = subscriptions.find((s) => s.id === one[1]);
      if (!row || row.deleted === true) return json(404, { errors: [{ code: "not_found", description: "" }] });
      if (one[2]) {
        const status = url.searchParams.get("status");
        return json(200, page(payments.filter((p) => p.subscription === row.id && (!status || p.status === status))));
      }
      if (method === "PUT") return json(200, Object.assign(row, body));
      if (method === "DELETE") {
        row.deleted = true;
        return json(200, { deleted: true, id: row.id });
      }
    }
    const qr = /^\/payments\/([^/]+)\/pixQrCode$/u.exec(route);
    if (qr) return payments.some((p) => p.id === qr[1]) ? json(200, RECORDED.pixQrCode) : json(404, { errors: [] });
    if (route === "/pix/addressKeys")
      return json(200, page([{ id: "key_1", key: "chave", type: "EVP", status: "ACTIVE" }]));
    return json(404, { errors: [{ code: "not_found", description: "" }] });
  };
  return { fetch: fetchImpl, requests, customers, subscriptions, payments };
}

function scripted(...answers: Scripted[]) {
  const requests: Array<{ method: string; url: string; body: Record<string, unknown> | null }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    requests.push({
      method: init?.method ?? "GET",
      url: String(input),
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null,
    });
    const answer = answers.shift() ?? { status: 500, body: {} };
    if (answer === "network") throw new TypeError("fetch failed");
    return json(answer.status, answer.body);
  };
  return { fetch: fetchImpl, requests };
}

describe("Asaas, request by request", () => {
  it("sends the key in access_token and a User-Agent, to the sandbox unless told otherwise", async () => {
    const server = asaasLike();
    const provider = new AsaasBilling({ apiKey: "chave-de-teste", baseUrl: "", fetch: server.fetch });
    await provider.ensureCustomer(PAYER);
    const first = server.requests[0]!;
    assert.equal(first.url.origin + "/v3", ASAAS_SANDBOX);
    assert.equal(first.headers.get("access_token"), "chave-de-teste");
    assert.equal(first.headers.get("user-agent"), "OneJur");
    assert.equal(first.headers.get("authorization"), null);
  });

  it("makes a customer with the digits, the firm as reference and a mobile only when it is one", async () => {
    const server = asaasLike();
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch });
    const made = await provider.ensureCustomer({ ...PAYER, postalCode: "74000-000", addressNumber: " 12 " });
    assert.ok(made.ok);
    const post = server.requests.find((r) => r.method === "POST")!;
    assert.deepEqual(post.body, {
      name: "Escritório de Teste A",
      cpfCnpj: "52998224725",
      email: "financeiro@escritorio-a.invalid",
      externalReference: FIRM,
      postalCode: "74000000",
      addressNumber: "12",
      mobilePhone: "62999990000",
    });
  });

  it("takes a customer the panel made with the same document and stamps it with the firm", async () => {
    const server = asaasLike();
    server.customers.push({ object: "customer", id: "cus_painel", cpfCnpj: "52998224725", deleted: false });
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch });
    const found = await provider.ensureCustomer({ ...PAYER, firmId: OTHER_FIRM });
    assert.deepEqual(found, { ok: true, customerId: "cus_painel" });
    const put = server.requests.find((r) => r.method === "PUT")!;
    assert.equal(put.url.pathname, "/v3/customers/cus_painel");
    assert.deepEqual(put.body, { externalReference: OTHER_FIRM });
    assert.equal(server.requests.filter((r) => r.method === "POST").length, 0);
  });

  it("writes the subscription in reais with the provider's names", async () => {
    const server = asaasLike();
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch, pollMs: 0 });
    const made = await provider.startSubscription(
      start("cus_1", {
        cycle: "yearly",
        valueCents: 479_040,
        returnUrl: "https://app.onejur.invalid/assinatura/volta",
      }),
    );
    assert.ok(made.ok);
    const post = server.requests.find((r) => r.method === "POST")!;
    assert.deepEqual(post.body, {
      customer: "cus_1",
      billingType: "PIX",
      value: 4790.4,
      nextDueDate: "2099-03-10",
      cycle: "YEARLY",
      description: "OneJur, plano Escritório, mensal",
      externalReference: REFERENCE,
      callback: { successUrl: "https://app.onejur.invalid/assinatura/volta", autoRedirect: true },
    });
    assert.equal(made.pix?.expiresAt, "2100-03-10T23:59:59-03:00");
  });

  it("sends the subscription again without the return address the account refused", async () => {
    const server = scripted(
      { status: 200, body: page([]) },
      { status: 400, body: { errors: [{ code: "invalid_callback", description: "" }] } },
      { status: 200, body: { object: "subscription", id: "sub_2", status: "ACTIVE" } },
      { status: 200, body: page([]) },
      { status: 200, body: page([payment("pay_2", "PENDING", "2099-03-10", { subscription: "sub_2" })]) },
      { status: 200, body: RECORDED.pixQrCode },
    );
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch, pollMs: 0 });
    const made = await provider.startSubscription(start("cus_1", { returnUrl: "https://app.onejur.invalid/volta" }));
    assert.ok(made.ok);
    assert.equal(made.subscriptionId, "sub_2");
    assert.ok(server.requests[1]!.body?.callback);
    assert.equal(server.requests[2]!.body?.callback, undefined);
    assert.equal(made.charge?.id, "pay_2");
  });

  it("never reports as failed a subscription that exists, even with its charge unread", async () => {
    const server = scripted(
      { status: 200, body: page([]) },
      { status: 200, body: { object: "subscription", id: "sub_3", status: "ACTIVE" } },
      ...Array.from({ length: 6 }, () => "network" as const),
    );
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch, pollMs: 0 });
    const made = await provider.startSubscription(start("cus_1"));
    assert.deepEqual(made, { ok: true, subscriptionId: "sub_3", adopted: false, charge: null, pix: null });
  });

  it("asks for the oldest overdue charge first, then the oldest pending", async () => {
    const server = scripted(
      { status: 200, body: page([]) },
      {
        status: 200,
        body: page([payment("pay_b", "PENDING", "2099-05-10"), payment("pay_a", "PENDING", "2099-04-10")]),
      },
    );
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch });
    const open = await provider.openCharge("sub_1");
    assert.ok(open.ok);
    assert.equal(open.charge?.id, "pay_a");
    assert.equal(open.charge?.valueCents, 49_900);
    assert.match(server.requests[0]!.url, /\/subscriptions\/sub_1\/payments\?status=OVERDUE$/u);
    assert.match(server.requests[1]!.url, /status=PENDING$/u);
  });

  it("says each refusal as a code, the provider's own code kept and its words left out", async () => {
    assert.deepEqual(codeOfAsaas(401, RECORDED.unauthorized), { code: "refused", detail: "invalid_access_token" });
    assert.deepEqual(codeOfAsaas(400, RECORDED.invalidValue), { code: "refused", detail: "invalid_value" });
    assert.deepEqual(codeOfAsaas(400, RECORDED.invalidDocument), {
      code: "document_invalid",
      detail: "invalid_cpfCnpj",
    });
    assert.deepEqual(codeOfAsaas(429, RECORDED.rateLimited), { code: "unavailable", detail: "too_many_requests" });
    assert.deepEqual(codeOfAsaas(502, null), { code: "unavailable" });
    assert.deepEqual(codeOfAsaas(404, { errors: [] }), { code: "not_found" });
    assert.deepEqual(codeOfAsaas(403, "<html>"), { code: "refused", detail: "http_403" });

    const lost = new AsaasBilling({ apiKey: "k", fetch: scripted("network").fetch });
    assert.deepEqual(await lost.changeValue("sub_1", 100, "x"), { ok: false, code: "unavailable" });
  });

  it("schedules the end with endDate, undoes it with null and treats a gone subscription as ended", async () => {
    const server = scripted(
      { status: 200, body: { id: "sub_1" } },
      { status: 200, body: { id: "sub_1" } },
      { status: 404, body: { errors: [{ code: "not_found", description: "" }] } },
    );
    const provider = new AsaasBilling({ apiKey: "k", fetch: server.fetch });
    await provider.endOn("sub_1", "2099-04-09");
    await provider.endOn("sub_1", null);
    assert.deepEqual(await provider.cancel("sub_1"), { ok: true });
    assert.deepEqual(server.requests[0]!.body, { endDate: "2099-04-09" });
    assert.deepEqual(server.requests[1]!.body, { endDate: null });
    assert.equal(server.requests[2]!.method, "DELETE");
  });

  it("takes Pix only with an active key", async () => {
    const none = new AsaasBilling({
      apiKey: "k",
      fetch: scripted({ status: 200, body: page([{ id: "key_1", status: "AWAITING_ACTIVATION" }]) }).fetch,
    });
    assert.equal(await none.pixAvailable(), false);
    const down = new AsaasBilling({ apiKey: "k", fetch: scripted("network").fetch });
    assert.equal(await down.pixAvailable(), false);
  });
});

// ---------- the webhook ----------

/** The reference's PAYMENT_RECEIVED example (2026-12-10), the person's data left out. */
const RECEIVED = {
  id: "evt_05b708f961d739ea7eba7e4db318f621&368604920",
  event: "PAYMENT_RECEIVED",
  dateCreated: "2024-06-12 16:45:03",
  account: { id: "00000000-0000-0000-0000-000000000000", ownerId: null },
  payment: {
    object: "payment",
    id: "pay_080225913252",
    dateCreated: "2099-03-01",
    customer: "cus_G7Dvo4iphUNk",
    subscription: "sub_VXJBYgP2u0eO",
    dueDate: "2099-03-10",
    originalDueDate: "2099-03-10",
    value: 499,
    netValue: 494.01,
    billingType: "PIX",
    status: "RECEIVED",
    confirmedDate: "2099-03-09",
    paymentDate: "2099-03-09",
    clientPaymentDate: "2099-03-09",
    invoiceUrl: "https://www.asaas.com/i/080225913252",
    externalReference: REFERENCE,
    deleted: false,
  },
};

describe("the webhook", () => {
  it("reads a payment received as paid, with the cycle it pays for", () => {
    assert.deepEqual(readEvent(RECEIVED), {
      kind: "paid",
      id: RECEIVED.id,
      chargeId: "pay_080225913252",
      subscriptionId: "sub_VXJBYgP2u0eO",
      valueCents: 49_900,
      paidOn: "2099-03-09",
      cycleStart: "2099-03-10",
      invoiceUrl: "https://www.asaas.com/i/080225913252",
      reference: REFERENCE,
    });
  });

  it("reads overdue, refused card, refunds, chargebacks and the subscription's end", () => {
    const as = (event: string) => readEvent({ ...RECEIVED, event })?.kind;
    assert.equal(as("PAYMENT_CONFIRMED"), "paid");
    assert.equal(as("PAYMENT_OVERDUE"), "failed");
    assert.equal(as("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED"), "failed");
    assert.equal(as("PAYMENT_REFUNDED"), "reverted");
    assert.equal(as("PAYMENT_PARTIALLY_REFUNDED"), "reverted");
    assert.deepEqual(readEvent({ ...RECEIVED, event: "PAYMENT_CHARGEBACK_REQUESTED" }), {
      kind: "reverted",
      id: RECEIVED.id,
      chargeId: "pay_080225913252",
      subscriptionId: "sub_VXJBYgP2u0eO",
      how: "chargeback",
      reference: REFERENCE,
    });
    assert.deepEqual(readEvent({ ...RECEIVED, event: "PAYMENT_CREATED" }), {
      kind: "ignored",
      id: RECEIVED.id,
      event: "PAYMENT_CREATED",
    });
    assert.deepEqual(
      readEvent({ id: "evt_2", event: "SUBSCRIPTION_DELETED", subscription: { id: "sub_1", externalReference: "x" } }),
      { kind: "canceled", id: "evt_2", subscriptionId: "sub_1", reference: null },
    );
    assert.equal(
      readEvent({ id: "evt_3", event: "SUBSCRIPTION_UPDATED", subscription: { id: "sub_1" } })?.kind,
      "ignored",
    );
  });

  it("refuses what is not an event and keeps a reference that is not OneJur's out", () => {
    assert.equal(readEvent(null), null);
    assert.equal(readEvent("PAYMENT_RECEIVED"), null);
    assert.equal(readEvent({ event: "PAYMENT_RECEIVED", payment: RECEIVED.payment }), null);
    assert.equal(readEvent({ id: "evt_4", event: "PAYMENT_RECEIVED" }), null);
    const typed = readEvent({ ...RECEIVED, payment: { ...RECEIVED.payment, externalReference: "pedido-123" } });
    assert.equal(typed?.kind === "paid" && typed.reference, null);
  });

  it("checks the token in constant time and refuses all while none is set", () => {
    const token = "t".repeat(40);
    assert.equal(tokenOk(token, token), true);
    assert.equal(tokenOk(`${token}x`, token), false);
    assert.equal(tokenOk(null, token), false);
    assert.equal(tokenOk(token, undefined), false);
    assert.equal(tokenOk("curto", "curto"), false);
    assert.equal(tokenShapeOk("com espaço".padEnd(40, "x")), false);
  });
});

// ---------- the pure parts ----------

describe("the reference and the money", () => {
  it("packs the firm and the plan and reads only its own", () => {
    assert.equal(REFERENCE, `onejur:${FIRM}:escritorio`);
    assert.deepEqual(readReference(REFERENCE), { firmId: FIRM, planKey: "escritorio" });
    assert.equal(readReference("onejur:nao-e-uuid:escritorio"), null);
    assert.equal(readReference(null), null);
    assert.throws(() => packReference({ firmId: FIRM, planKey: "Plano Grande" }));
    assert.ok(REFERENCE.length <= 100);
  });

  it("keeps cents whole both ways", () => {
    assert.equal(toReais(49_990), 499.9);
    assert.equal(toCents(499.9), 49_990);
    assert.equal(toCents(0.1 + 0.2), 30);
    assert.equal(toCents("x"), 0);
  });

  it("moves a day by a cycle, the last day of a shorter month standing in", () => {
    assert.equal(addCycle("2099-01-31", "monthly"), "2099-02-28");
    assert.equal(addCycle("2099-12-15", "monthly"), "2100-01-15");
    assert.equal(addCycle("2096-02-29", "yearly"), "2097-02-28");
  });
});
