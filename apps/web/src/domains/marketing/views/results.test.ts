import { describe, expect, it } from "vitest";
import { billChannelLine, billCost, costChoice, costDone, costWhy, dayOf } from "./cost-choice.ts";
import {
  channelCaseKeys,
  channelCost,
  channelNameKey,
  channelReach,
  compared,
  confirmableRows,
  costPerCase,
  costsToPay,
  deltaText,
  feeBar,
  givenAsProposed,
  isHoped,
  proposalWhy,
  resultsAddressOf,
  resultsDays,
  resultsEmpty,
  resultsHref,
  resultsOf,
  spanOf,
  type ChannelRow,
  type CostItem,
} from "./results.ts";

const AREA = "11111111-1111-4111-8111-111111111111";
const BILL = "22222222-2222-4222-8222-222222222222";
const ROW = "33333333-3333-4333-8333-333333333333";
const money = (cents: number) => `R$ ${(cents / 100).toFixed(2)}`;

const row = (patch: Partial<ChannelRow>): ChannelRow => ({
  key: "ads",
  leads: 0,
  leadsWon: 0,
  cases: 0,
  receivedCents: 0,
  openCents: 0,
  costCents: null,
  ...patch,
});

const item = (patch: Partial<CostItem>): CostItem => ({
  row: ROW,
  kind: "bill",
  id: BILL,
  payee: "Meta Platforms Ireland",
  description: "Anúncios de novembro",
  cents: 100_000,
  day: "2099-11-10",
  paidOn: "2099-11-12",
  status: "paid",
  proposed: null,
  proposedBy: null,
  reason: null,
  failed: false,
  channel: null,
  who: null,
  at: null,
  ...patch,
});

const READY = {
  access: "ready",
  period: { first: "2099-11-01", last: "2099-11-01", months: 1, before: "2099-10-01" },
  areas: [{ id: AREA, name: "Consumidor", module: false }, { id: "x" }],
  area: null,
  channels: [
    { key: "ads", leads: 10, leads_won: 2, cases: 3, received: 50_000, open: "20000", cost: 90_000 },
    { key: "referral", leads: 0, leads_won: 0, cases: 1, received: 0, open: 0, cost: null },
    { key: "unknown", leads: 1 },
  ],
  totals: {
    received: 50_000,
    received_before: 40_000,
    open: 20_000,
    cases: 4,
    cases_before: 2,
    leads: 10,
    test_cases: 2,
  },
  costs: { total: 90_000, before: 0, ads: 60_000, organic: 0, general: 30_000, waiting: 0 },
  items: {
    waiting_count: 2,
    waiting_person: 1,
    waiting: [
      { row: ROW, kind: "bill", id: BILL, payee: "Meta", cents: 100, day: "2099-11-10", proposed: "ads" },
      { kind: "bill", id: "bad-day", day: "10/11/2099" },
    ],
    done: [],
  },
  may: { confirm: true },
};

describe("the results' read", () => {
  it("reads a ready answer, leaving out what is not a channel, an area or a cost", () => {
    const read = resultsOf(READY);
    expect(read?.access).toBe("ready");
    if (read?.access !== "ready") return;
    const r = read.results;
    expect(r.period.months).toBe(1);
    expect(r.period.compareMoney).toBe(false);
    expect(r.areas).toEqual([{ id: AREA, name: "Consumidor", module: false }]);
    expect(r.channels.map((c) => c.key)).toEqual(["ads", "referral"]);
    expect(r.channels[0]).toMatchObject({ leadsWon: 2, openCents: 20_000, costCents: 90_000 });
    expect(r.channels[1]!.costCents).toBeNull();
    expect(r.totals.leadsBefore).toBe(0);
    expect(r.totals.testCases).toBe(2);
    expect(r.waiting).toHaveLength(1);
    expect(r.waiting[0]).toMatchObject({ proposed: "ads", paidOn: null, status: "open" });
    expect(r.waitingCount).toBe(2);
    expect(r.waitingPerson).toBe(1);
    expect(r.mayConfirm).toBe(true);
  });

  it("says why there is nothing for a person, and no answer is never an empty page", () => {
    const compared = resultsOf({ ...READY, period: { ...READY.period, compare_money: true } });
    expect(compared?.access === "ready" && compared.results.period.compareMoney).toBe(true);
    expect(resultsOf({ access: "none" })).toEqual({ access: "none" });
    expect(resultsOf({ access: "closed", decides: true })).toEqual({ access: "closed", decides: true });
    expect(resultsOf(null)).toBeNull();
    expect(resultsOf({ ...READY, period: { ...READY.period, months: 6 } })).toBeNull();
    expect(resultsOf({ ...READY, channels: undefined })).toBeNull();
  });
});

describe("the results' address", () => {
  it("reads the span, the area and the panel, the defaults when the address asks another", () => {
    expect(spanOf("3")).toBe(3);
    expect(spanOf("6")).toBe(1);
    expect(spanOf(undefined)).toBe(1);
    expect(resultsAddressOf({ periodo: "12", area: AREA, custos: "1" })).toEqual({
      span: 12,
      area: AREA,
      costs: true,
    });
    expect(resultsAddressOf({ area: "nada", custos: "0" })).toEqual({ span: 1, area: null, costs: false });
  });

  it("writes the address with the defaults left out", () => {
    const address = resultsAddressOf({});
    expect(resultsHref(address, {})).toBe("/marketing/resultados");
    expect(resultsHref(address, { span: 3, area: AREA, costs: true })).toBe(
      `/marketing/resultados?periodo=3&area=${AREA}&custos=1`,
    );
  });
  it("gives /casos the days it counts and the channels a line holds (marketing-6)", () => {
    expect(resultsDays({ first: "2026-11-01", last: "2026-11-01" })).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(resultsDays({ first: "2025-12-01", last: "2026-11-01" })).toEqual({ from: "2025-12-01", to: "2026-11-30" });
    expect(resultsDays({ first: "2028-02-01", last: "2028-02-01" })).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(channelCaseKeys("referral", false)).toEqual(["referral", "agency"]);
    expect(channelCaseKeys("referral", true)).toEqual(["referral"]);
    expect(channelCaseKeys("agency", true)).toEqual(["agency"]);
    expect(channelCaseKeys("none", false)).toEqual(["none"]);
  });
});

describe("a channel's row", () => {
  it("names a channel as the Funil does, an agency and no origin by their own words", () => {
    expect(channelNameKey("ads")).toBe("origin.ads");
    expect(channelNameKey("agency")).toBe("res.channel.agency");
    expect(channelNameKey("none")).toBe("res.channel.none");
  });

  it("never gives a referral or a client who came back a cost, and never says R$ 0,00 per case", () => {
    expect(channelCost(row({ key: "referral", cases: 3 }), false, money)).toEqual({
      cost: { key: "res.cost.never" },
      perCase: { key: "res.per_case.not_applicable" },
    });
    expect(channelCost(row({ key: "none" }), false, money).cost.key).toBe("res.cost.no_channel");
    expect(channelCost(row({ cases: 2, costCents: 0 }), false, money)).toEqual({
      cost: { key: "res.cost.none_given" },
      perCase: { key: "res.per_case.no_cost" },
    });
    expect(channelCost(row({ costCents: 500 }), false, money).perCase.key).toBe("res.per_case.no_case");
    expect(channelCost(row({ cases: 3, costCents: 1000 }), false, money)).toEqual({
      cost: { key: "res.money", values: { value: "R$ 10.00" } },
      perCase: { key: "res.money", values: { value: "R$ 3.33" } },
    });
  });

  it("does not divide the firm's costs by one area's cases", () => {
    expect(channelCost(row({ cases: 3, costCents: 1000 }), true, money)).toEqual({
      cost: { key: "res.cost.firm_wide" },
      perCase: { key: "res.cost.firm_wide" },
    });
  });

  it("says how far its leads went, with no leads for a case with no origin", () => {
    expect(channelReach(row({ leads: 48, leadsWon: 9, cases: 9 }))).toEqual([
      { key: "res.reach.leads", values: { count: 48 } },
      { key: "res.reach.cases", values: { count: 9 } },
      { key: "res.reach.rate", values: { rate: 19 } },
    ]);
    expect(channelReach(row({ key: "none", cases: 1 }))).toEqual([{ key: "res.reach.case_one" }]);
    expect(channelReach(row({ leads: 1 }))).toEqual([
      { key: "res.reach.lead_one" },
      { key: "res.reach.cases_none" },
      { key: "res.reach.rate", values: { rate: 0 } },
    ]);
  });

  it("draws each bar against the largest row's fees", () => {
    const rows = [row({ receivedCents: 600, openCents: 200 }), row({ key: "site", receivedCents: 200 })];
    expect(feeBar(rows[0]!, rows)).toEqual({ paid: 75, open: 25 });
    expect(feeBar(rows[1]!, rows)).toEqual({ paid: 25, open: 0 });
    expect(feeBar(row({}), [row({})])).toEqual({ paid: 0, open: 0 });
  });
});

describe("the costs", () => {
  it("counts the bills still to pay of the period once, never an entry nor one of another month", () => {
    const results = {
      period: { first: "2099-11-01", last: "2099-11-01", months: 1 as const, before: "2099-10-01" },
      waiting: [item({ status: "open", cents: 300 }), item({ kind: "entry", id: "e", status: "paid" })],
      done: [item({ status: "open", cents: 300 }), item({ id: "late", status: "open", day: "2099-12-01" })],
    };
    expect(costsToPay(results)).toBe(300);
    expect(costsToPay({ ...results, waiting: [item({ id: "last", status: "open", day: "2099-11-30" })] })).toBe(
      100_300,
    );
  });

  it("says a period empty only when it holds nothing at all, a bill to pay included", () => {
    const empty = {
      period: { first: "2099-11-01", last: "2099-11-01" },
      channels: [],
      totals: {
        receivedCents: 0,
        receivedBeforeCents: 9_000,
        openCents: 0,
        cases: 0,
        casesBefore: 3,
        leads: 0,
        leadsBefore: 0,
        testCases: 1,
      },
      costs: {
        totalCents: 0,
        beforeCents: 0,
        adsCents: 0,
        organicCents: 0,
        generalCents: 0,
        waitingCents: 0,
      },
      waiting: [],
      done: [],
      waitingCount: 0,
    };
    expect(resultsEmpty(empty)).toBe(true);
    expect(resultsEmpty({ ...empty, totals: { ...empty.totals, leads: 1 } })).toBe(false);
    expect(resultsEmpty({ ...empty, costs: { ...empty.costs, totalCents: 1 } })).toBe(false);
    expect(resultsEmpty({ ...empty, waitingCount: 1 })).toBe(false);
    expect(resultsEmpty({ ...empty, done: [item({ status: "open", channel: "ads" })] })).toBe(false);
  });

  it("divides a cost by the cases only when both are there", () => {
    expect(costPerCase(1000, 3)).toBe(333);
    expect(costPerCase(0, 3)).toBeNull();
    expect(costPerCase(1000, 0)).toBeNull();
  });

  it("says how OneJur came to each proposal", () => {
    expect(proposalWhy(item({}))).toEqual({ key: "cost.why.pending", channel: null });
    expect(proposalWhy(item({ failed: true })).key).toBe("cost.why.failed");
    expect(proposalWhy(item({ proposed: "ads", proposedBy: "vendor", reason: "Meta" }))).toEqual({
      key: "cost.why.vendor_ads",
      channel: "origin.ads",
      values: { vendor: "Meta" },
    });
    expect(proposalWhy(item({ proposed: "general", proposedBy: "vendor", reason: "Hostinger" })).key).toBe(
      "cost.why.vendor_site",
    );
    expect(proposalWhy(item({ proposed: "organic", proposedBy: "history" }))).toEqual({
      key: "cost.why.history",
      channel: "origin.organic",
      values: { payee: "Meta Platforms Ireland" },
    });
    expect(proposalWhy(item({ proposed: "ads", proposedBy: "ai", reason: "Fala de impulsionar posts" }))).toEqual({
      key: "cost.why.ai",
      channel: "origin.ads",
      values: { reason: "Fala de impulsionar posts." },
    });
    expect(proposalWhy(item({ proposed: "general", proposedBy: "ai" })).key).toBe("cost.why.ai_plain");
  });

  it("confirms together only what OneJur proposed", () => {
    expect(
      confirmableRows([item({ proposed: "ads" }), item({ row: null, proposed: "ads" }), item({ failed: true })]),
    ).toEqual([ROW]);
    expect(givenAsProposed({ channel: "ads", proposed: "ads" })).toBe(true);
    expect(givenAsProposed({ channel: "organic", proposed: "ads" })).toBe(false);
    expect(givenAsProposed({ channel: null, proposed: null })).toBe(false);
  });
});

describe("a number beside the same span before", () => {
  it("says a large change as a share and a small one as the difference", () => {
    expect(compared(120, 100)).toEqual({ move: "up", difference: 20, percent: 20 });
    expect(compared(3, 1)).toEqual({ move: "up", difference: 2, percent: null });
    expect(compared(1000, 1001)).toEqual({ move: "down", difference: -1, percent: null });
    expect(deltaText(compared(80, 100), String)).toBe("-20%");
    expect(deltaText(compared(3, 1), String)).toBe("+2");
    expect(deltaText(compared(5, 5), String)).toBeNull();
  });

  it("marks only the move the card hopes for", () => {
    expect(isHoped(compared(2, 1), "up")).toBe(true);
    expect(isHoped(compared(1, 2), "up")).toBe(false);
    expect(isHoped(compared(1, 2), "down")).toBe(true);
    expect(isHoped(compared(2, 1), null)).toBe(false);
  });
});

describe("a cost as its island draws it", () => {
  it("writes days as people do, in Brasília", () => {
    expect(dayOf("2099-11-30")).toBe("30/11/2099");
    expect(dayOf("2099-12-01T01:00:00Z")).toBe("30/11/2099");
  });

  it("says the cost, when it was paid or falls due, and why OneJur proposes its channel", () => {
    const paid = costChoice(item({ proposed: "ads", proposedBy: "vendor", reason: "Meta" }));
    expect(paid).toMatchObject({
      title: "Meta Platforms Ireland",
      line: "Anúncios de novembro · pago em 12/11/2099",
      proposed: "ads",
      channel: null,
      done: null,
    });
    expect(paid.amount).toContain("1.000,00");
    expect(paid.why).toContain("Meta está na lista de quem vende anúncios");
    expect(costChoice(item({ payee: null, status: "open" })).line).toBe("vence em 10/11/2099");
    expect(costChoice(item({ payee: null, description: null })).title).toBe("Conta sem nome");
    expect(costWhy(item({ failed: true }))).toContain("não conseguiu ler este custo");
  });

  it("says who gave the channel and whether as OneJur proposed", () => {
    const at = "2099-11-20T15:00:00Z";
    expect(costDone(item({ channel: "ads", proposed: "ads", who: "Ana", at }))).toMatch(
      /^Anúncio · proposto pelo .+, confirmado por Ana em 20\/11\/2099$/u,
    );
    expect(costDone(item({ channel: "general", proposed: "ads", who: null, at }))).toBe(
      "Geral · escolhido em 20/11/2099",
    );
    expect(costDone(item({}))).toBeNull();
    expect(costChoice(item({ channel: "organic", who: "Ana", at })).why).toBeNull();
  });

  it("says a bill's channel on the list of bills, OneJur's own work asking nobody", () => {
    const base = { bill: BILL, proposed_by: null, reason: null, failed: false, who: null, at: null };
    expect(billChannelLine({ ...base, proposed: null, channel: "ads" })).toEqual({
      text: "Canal de marketing: Anúncio",
      waiting: false,
    });
    expect(billChannelLine({ ...base, proposed: "organic", channel: null })).toMatchObject({ waiting: true });
    expect(billChannelLine({ ...base, proposed: null, channel: null, failed: true })).toEqual({
      text: "Canal de marketing a confirmar",
      waiting: true,
    });
    expect(billChannelLine({ ...base, proposed: null, channel: null }).waiting).toBe(false);
    // Under its name, on the bill's own page, the line leaves the name out.
    expect(billChannelLine({ ...base, proposed: null, channel: "ads" }, true).text).toBe("Anúncio");
    expect(billChannelLine({ ...base, proposed: "organic", channel: null }, true).text).toMatch(
      /^A confirmar: o .+ propõe Procura direta$/u,
    );
    expect(billChannelLine({ ...base, proposed: null, channel: null, failed: true }, true).text).toBe("A confirmar");
    const cost = billCost(
      { ...base, proposed: "ads", proposed_by: "vendor", reason: "Meta", channel: null },
      {
        id: BILL,
        counterparty: "Meta",
        description: null,
        cents: "5000",
        due_on: "2099-11-10",
        paid_on: null,
        status: "open",
      },
    );
    expect(cost).toMatchObject({ kind: "bill", cents: 5000, row: null, proposedBy: "vendor", paidOn: null });
  });
});
