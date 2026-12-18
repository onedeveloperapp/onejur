// The counter of trips per loader (docs/PLANO.md 4.3, the budget by kind of request; 4.8): every function a domain's
// door exports, called through the real db module against the embedded database, opens at most the transactions
// budgets.json allows ("trips"). A function a door exports that the table below does not call fails, so a new loader
// or action arrives with its count. Each transaction is one pipelined trip and its commit.
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Claims } from "./db.ts";

const url = process.env.EMBEDDED_DB_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const domainsRoot = path.join(here, "..", "domains");
const budgets = JSON.parse(readFileSync(path.join(here, "..", "..", "..", "..", "budgets.json"), "utf8")) as {
  trips: { perLoader: number; perAction: number; exceptions: Record<string, { transactions: number; why: string }> };
};

// An action reads its session from the request's cookies; here the person signed in below stands for it. The sign-in
// service is absent: what the door asks of it answers that it is unavailable, with no transaction.
const session = vi.hoisted(() => ({ claims: null as Claims | null }));
vi.mock("./session.ts", () => ({
  currentClaims: async () => session.claims,
  authClient: async () => null,
  requestOrigin: async () => "http://localhost",
}));
// The public site's reads are kept by Next's cache, which only a request of Next has (the site domain's queries): here
// each runs straight through to the database, so its trips are counted, and a tag an act moves is nothing.
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  unstable_cache: <T>(work: T) => work,
  revalidateTag: () => undefined,
  revalidatePath: () => undefined,
}));

type Door = Record<string, unknown>;
type Doors = Record<string, Door>;
interface Call {
  /** none: a pure rule, a word or a call to the sign-in service, which opens no transaction at all. */
  kind: "loader" | "action" | "none";
  run: (doors: Doors, who: Claims, made: string[]) => Promise<unknown>;
}

function fn(doors: Doors, name: string): (...args: unknown[]) => Promise<unknown> {
  const [domain, exported] = name.split(".") as [string, string];
  return doors[domain]![exported] as (...args: unknown[]) => Promise<unknown>;
}

const reservation = { purpose: "upload", name: "Viagens.pdf", mime: "application/pdf", bytes: 10 };

/** A line of a spreadsheet of the previous system's deadlines whose number is none (TB-044). */
const DEADLINE_LINE = {
  line: 2,
  cnj: "sem número",
  title: "Recurso inominado",
  due_on: "2099-03-20",
  starts_on: null,
  starts_unread: false,
  responsible: null,
};

/** A token of the right shape that opens nothing. */
const TOKEN = "viagens-token-que-nao-abre-nada";

/** A call that may be refused: the refusal still counts its transaction. */
const settle = async (work: Promise<unknown>) => {
  await work.catch(() => null);
};

/** Runs with the stand-in of Google's calendar standing, as on a development machine. */
async function withCalendar(work: () => Promise<void>): Promise<void> {
  const before = process.env.CALENDAR_FAKE;
  process.env.CALENDAR_FAKE = "1";
  try {
    await work();
  } finally {
    if (before === undefined) delete process.env.CALENDAR_FAKE;
    else process.env.CALENDAR_FAKE = before;
  }
}

/** Runs with the signature platform's stand-in standing, as on a development machine. */
async function withSimulator(work: () => Promise<void>): Promise<void> {
  const before = process.env.SIGNATURES_SIMULATOR;
  process.env.SIGNATURES_SIMULATOR = "1";
  try {
    await work();
  } finally {
    if (before === undefined) delete process.env.SIGNATURES_SIMULATOR;
    else process.env.SIGNATURES_SIMULATOR = before;
  }
}

/** A sheet of a package as the database answers it, for the pure functions of the third way. */
const SHEET = {
  packageId: "00000000-0000-4000-8000-000000000001",
  lawsuitId: null,
  caseId: null,
  kind: "juizado",
  court: "TJGO",
  courtState: "GO",
  system: "projudi",
  screen: null,
  comarca: "Anápolis",
  unit: null,
  incident: null,
  valueCents: null,
  codes: { class: 436, subject: null, moral: 7779 },
  areaFiling: null,
  claimants: [],
  defendant: null,
  defendants: [],
  lawyers: [],
  files: [],
};

const none = (name: string, ...args: unknown[]): Call => ({
  kind: "none",
  run: (d) => settle(Promise.resolve(fn(d, name)(...args))),
});

/** Every function of every door, with how it is called; a refusal still counts its transaction. */
const CALLS: Record<string, Call> = {
  // The books' part "contas" (F10): the bills, their payments and reminders, the series and the old bills brought.
  "financeiro.readBills": {
    kind: "loader",
    run: (d, who) =>
      settle(
        fn(d, "financeiro.readBills")(who, { view: "pagar", query: null, order: "vencimento", page: 1, size: 100 }),
      ),
  },
  "financeiro.readBill": { kind: "loader", run: (d, who) => settle(fn(d, "financeiro.readBill")(who, randomUUID())) },
  "financeiro.readPaymentInfo": { kind: "loader", run: (d, who) => settle(fn(d, "financeiro.readPaymentInfo")(who)) },
  "financeiro.saveBill": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.saveBill",
        )({ id: null, fields: { direction: "pay", counterparty: "Viagens", cents: 100, due_on: "2099-01-10" } }),
      ),
  },
  "financeiro.payBill": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.payBill",
        )({ bill: randomUUID(), account_id: randomUUID(), paid_on: "2099-01-10", cents: 100, way: "whole" }),
      ),
  },
  "financeiro.splitPayment": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.splitPayment")({ payment: randomUUID(), fine: 1, interest: 1 })),
  },
  "financeiro.renegotiateBill": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.renegotiateBill",
        )({
          bill: randomUUID(),
          parts: [
            { cents: 50, due_on: "2099-02-10" },
            { cents: 50, due_on: "2099-03-10" },
          ],
          reason: "Viagens renegocia",
        }),
      ),
  },
  "financeiro.closeBill": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.closeBill")({ bill: randomUUID(), how: "cancel", reason: "Viagens cancela" })),
  },
  "financeiro.setBillReminder": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.setBillReminder")({ bill: randomUUID(), remind: true })),
  },
  "financeiro.savePaymentInfo": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "financeiro.savePaymentInfo")({ pix_kind: null, pix_key: null, beneficiary: null, link: null })),
  },
  "financeiro.setReminders": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.setReminders")({ on: false })),
  },
  "financeiro.stopSeries": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.stopSeries")({ series: randomUUID(), reason: "Viagens para" })),
  },
  "financeiro.importBills": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.importBills",
        )({ batch: null, file: "viagens.csv", lines: [{ line: 1, problem: "no_value" }] }),
      ),
  },
  "financeiro.undoBillsImport": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.undoBillsImport")({ batch: randomUUID(), reason: "Viagens desfaz" })),
  },
  "financeiro.requestBooksReading": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "financeiro.requestBooksReading")({ fileId: randomUUID(), direction: "pay", target: "bill" })),
  },
  "financeiro.pixKeyWords": none("financeiro.pixKeyWords", "cpf", "12345678909"),
  "financeiro.isPixKind": none("financeiro.isPixKind", "cpf"),
  "financeiro.billMoney": none("financeiro.billMoney", 100),
  "financeiro.billDay": none("financeiro.billDay", "2099-01-10"),
  "financeiro.billStanding": none(
    "financeiro.billStanding",
    { direction: "pay", status: "open", due_on: "2099-01-10", paid_on: null },
    "2099-01-01",
  ),
  "financeiro.reminderLineWords": none(
    "financeiro.reminderLineWords",
    { direction: "receive", status: "open", due_on: "2099-01-10", rest: 100, off_reason: null },
    [],
    "2099-01-01",
    true,
    true,
  ),
  "financeiro.stepsWords": none(
    "financeiro.stepsWords",
    { direction: "receive", status: "open", due_on: "2099-01-10", rest: 100, off: false },
    [],
    "2099-01-01",
    true,
    true,
  ),
  "financeiro.skipWords": none("financeiro.skipWords", "no_phone"),
  "financeiro.receiptWords": none("financeiro.receiptWords", "issued"),
  "financeiro.reminderHiddenWords": none("financeiro.reminderHiddenWords"),
  "financeiro.booksDocumentWords": none("financeiro.booksDocumentWords"),
  "financeiro.newBillWords": none("financeiro.newBillWords"),
  "financeiro.payWords": none("financeiro.payWords"),
  "financeiro.byCount": none("financeiro.byCount", { one: "1 conta", other: "2 contas" }, 2),
  "financeiro.importCounts": none("financeiro.importCounts"),
  "atendimento.inboxByDay": none(
    "atendimento.inboxByDay",
    [{ at: "2099-01-10T12:00:00Z" }],
    new Date("2099-01-10T15:00:00Z"),
  ),
  "atendimento.inboxFailedWords": none("atendimento.inboxFailedWords", "rejected_template"),
  "atendimento.inboxHolderWords": none("atendimento.inboxHolderWords", "onejur", null),
  "atendimento.inboxKindWords": none("atendimento.inboxKindWords", { kind: "text" }),
  "atendimento.inboxOwesWords": none("atendimento.inboxOwesWords", "draft"),
  "atendimento.inboxPreviewWords": none("atendimento.inboxPreviewWords", {
    last_preview: "Bom dia.",
    last_author: "client",
    last_by: null,
    last_by_me: null,
  }),
  "atendimento.inboxReplyHold": none("atendimento.inboxReplyHold", { number_active: true, window_until: null }),
  "atendimento.inboxRowState": none(
    "atendimento.inboxRowState",
    { owes: null, holder: "onejur", held_by: null, waits_since: null, wait_owner: null },
    new Date("2099-01-10T15:00:00Z"),
  ),
  "atendimento.inboxRowTime": none(
    "atendimento.inboxRowTime",
    "2099-01-10T12:00:00Z",
    new Date("2099-01-10T15:00:00Z"),
  ),
  "biblioteca.usesInForce": none("biblioteca.usesInForce", {
    firm: [],
    platform: [],
    areas: [],
    module: null,
    area: null,
  }),
  "biblioteca.usesWithout": none("biblioteca.usesWithout", []),
  "operador.entityWord": none("operador.entityWord", "case"),
  "operador.keptFacts": none("operador.keptFacts", { reason: "Pedido do escritório." }),
  "financeiro.splitWords": none("financeiro.splitWords"),
  "financeiro.renegotiateWords": none("financeiro.renegotiateWords"),
  "financeiro.reminderWords": none("financeiro.reminderWords"),
  "financeiro.importBillsWords": none("financeiro.importBillsWords"),
  "financeiro.paymentInfoWords": none("financeiro.paymentInfoWords"),
  "financeiro.remindersSwitchWords": none("financeiro.remindersSwitchWords"),
  // The books' part "dinheiro" (F10): a case's fees and costs and the clients' money.
  "financeiro.saveFeeTerms": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "financeiro.saveFeeTerms",
      )({ area_id: null, case_type: null, module_key: null, fees: { success_percent: "30" } })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(true);
    },
  },
  // The fee terms read again from the firm's contract (FI-042): the seam's firm has no contract, which is refused.
  "financeiro.askFeeTermsReading": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.askFeeTermsReading")({})) as { ok: boolean; code?: string };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.readingShown": none("financeiro.readingShown", null),
  "financeiro.typedFee": none("financeiro.typedFee", "entry_cents", 150000),
  "financeiro.everyCaseTerms": none("financeiro.everyCaseTerms", { terms: [] }),
  "financeiro.archiveFeeTerms": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.archiveFeeTerms")({ terms: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.saveCaseFees": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.saveCaseFees")({ case: randomUUID(), fromTerms: true })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.saveFeeSplit": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "financeiro.saveFeeSplit",
      )({
        case: randomUUID(),
        name: "Colega Viagens",
        document: "52998224725",
        bar_registration: "GO 12345",
        percent: "10",
      })) as { ok: boolean; code?: string };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.endFeeSplit": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.endFeeSplit")({ split: randomUUID(), reason: "Viagens encerra" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.saveCaseCost": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "financeiro.saveCaseCost",
      )({
        case: randomUUID(),
        description: "Custas",
        cents: 1000,
        spent_on: "2026-12-01",
        paid_by: "firm",
        owed_by: "client",
      })) as { ok: boolean; code?: string };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.absorbCaseCost": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.absorbCaseCost")({ cost: randomUUID(), reason: "Viagens absorve" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.setMoneyPath": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.setMoneyPath")({ path: "firm" })) as { ok: boolean; code?: string };
      expect(done.ok).toBe(true);
    },
  },
  "financeiro.setCaseMoneyPath": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.setCaseMoneyPath")({ case: randomUUID(), path: null })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.registerAlvara": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "financeiro.registerAlvara",
      )({ lawsuit: randomUUID(), fact: null, on: "2026-12-01", cents: 1000 })) as { ok: boolean; code?: string };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.recordSharePaid": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.recordSharePaid")({ share: randomUUID(), paidOn: "2026-12-01" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.decideHeldShare": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.decideHeldShare")({ share: randomUUID(), decision: "paid_whole" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.recordMinorOrder": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.recordMinorOrder")({ share: randomUUID(), order: "released" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.issueClientPaper": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "financeiro.issueClientPaper")({ paper: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(done.ok).toBe(false);
    },
  },
  "financeiro.giveLinkAccount": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "financeiro.giveLinkAccount")(TOKEN, { kind: "pix", pix_key: "12345678909" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "financeiro.confirmLinkShare": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "financeiro.confirmLinkShare")(TOKEN, { share: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "financeiro.readLinkPaperFile": {
    kind: "loader",
    run: async (d) => {
      expect(await fn(d, "financeiro.readLinkPaperFile")(TOKEN, randomUUID())).toBeNull();
    },
  },
  "financeiro.readShares": {
    kind: "loader",
    run: (d, who) => fn(d, "financeiro.readShares")(who, { view: "devidas", page: 1, size: 25 }),
  },
  "financeiro.readCaseMoney": { kind: "loader", run: (d, who) => fn(d, "financeiro.readCaseMoney")(who, randomUUID()) },
  "financeiro.readMoneySettings": { kind: "loader", run: (d, who) => fn(d, "financeiro.readMoneySettings")(who) },
  "financeiro.readTestStatement": {
    kind: "loader",
    run: async (d) => {
      expect(await fn(d, "financeiro.readTestStatement")(TOKEN)).toBeNull();
    },
  },
  "financeiro.testStatementOfx": none(
    "financeiro.testStatementOfx",
    { firm: "Viagens", releases: [], transfers: [], bills: [] },
    "2026-12-15",
  ),
  "financeiro.billWhat": none("financeiro.billWhat", {
    source: "fees",
    origin_key: "fees:x:entrada",
    description: null,
  }),
  "financeiro.centsField": none("financeiro.centsField", new FormData(), "cents"),
  "financeiro.dayOfText": none("financeiro.dayOfText", "15/12/2026"),
  "financeiro.feesOfForm": none("financeiro.feesOfForm", new FormData()),
  "financeiro.formText": none("financeiro.formText", new FormData(), "nome"),
  "financeiro.outcomeOf": none("financeiro.outcomeOf", { ok: false, code: "percent" }),
  "financeiro.percentField": none("financeiro.percentField", new FormData(), "success_percent"),
  "plataforma.readMarks": { kind: "loader", run: (d, who) => fn(d, "plataforma.readMarks")(who, randomUUID()) },
  "plataforma.readFrame": { kind: "loader", run: (d, who) => fn(d, "plataforma.readFrame")(who) },
  "plataforma.readWaiting": { kind: "loader", run: (d, who) => fn(d, "plataforma.readWaiting")(who) },
  // The Vercel's watch (F9; parity OP-052): one statement as the server, and the e-mails only to ALERT_EMAIL_TO.
  "plataforma.readWorkerBeat": { kind: "loader", run: (d) => fn(d, "plataforma.readWorkerBeat")() },
  "plataforma.watchPlatform": { kind: "loader", run: (d) => fn(d, "plataforma.watchPlatform")(new Date()) },
  "plataforma.watchConditions": none("plataforma.watchConditions", { database: "ok", workerAt: null }, new Date()),
  "plataforma.watchKey": none("plataforma.watchKey", "worker_silent", new Date(0)),
  "plataforma.bellSeen": {
    kind: "action",
    run: async (d) => {
      const seen = (await fn(d, "plataforma.bellSeen")({})) as { ok: boolean };
      expect(seen.ok).toBe(true);
    },
  },
  "plataforma.dismissAnnouncement": {
    kind: "action",
    run: async (d) => {
      const gone = await fn(d, "plataforma.dismissAnnouncement")({ announcement: randomUUID() });
      expect(gone).toMatchObject({ ok: true });
    },
  },
  "identidade.readTermsAsked": { kind: "loader", run: (d) => settle(fn(d, "identidade.readTermsAsked")()) },
  "identidade.readTermsOwed": { kind: "loader", run: (d, who) => settle(fn(d, "identidade.readTermsOwed")(who)) },
  "identidade.readLegalText": { kind: "loader", run: (d) => settle(fn(d, "identidade.readLegalText")("termos")) },
  "identidade.acceptTerms": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "identidade.acceptTerms")({ terms: [] });
      expect(done).toMatchObject({ ok: true, data: { owed: false } });
    },
  },
  "identidade.identityDay": none("identidade.identityDay", new Date(0)),
  "escritorio.readModules": { kind: "loader", run: (d, who) => settle(fn(d, "escritorio.readModules")(who)) },
  "documentos.readFileToOpen": {
    kind: "loader",
    run: (d, who) => fn(d, "documentos.readFileToOpen")(who, randomUUID()),
  },
  "documentos.readVerification": {
    kind: "loader",
    run: async (d) => {
      expect(await fn(d, "documentos.readVerification")("ABCDEFGHJKMN")).toBeNull();
    },
  },
  "documentos.reserveUpload": {
    kind: "action",
    run: async (d, _who, made) => {
      const reserved = (await fn(d, "documentos.reserveUpload")(reservation)) as {
        ok: boolean;
        data?: { fileId: string };
      };
      expect(reserved.ok).toBe(true);
      made.push(reserved.data!.fileId);
    },
  },
  "documentos.startUpload": {
    kind: "action",
    run: async (d, _who, made) => {
      const started = (await fn(d, "documentos.startUpload")(reservation)) as {
        ok: boolean;
        data?: { fileId: string };
      };
      expect(started.ok).toBe(true);
      made.push(started.data!.fileId);
    },
  },
  "documentos.finishUpload": {
    kind: "action",
    // A file that does not exist: the command refuses inside its one transaction and enqueues nothing.
    run: async (d) => {
      const finished = (await fn(d, "documentos.finishUpload")({ fileId: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(finished).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  // The door: the invitation a link opens, read by the server's own role, and the person's own.
  "identidade.readInvitation": { kind: "loader", run: (d) => fn(d, "identidade.readInvitation")(TOKEN) },
  "identidade.readMyInvitations": { kind: "loader", run: (d, who) => fn(d, "identidade.readMyInvitations")(who) },
  "identidade.readViewer": { kind: "loader", run: (d, who) => fn(d, "identidade.readViewer")(who) },
  // Creating an account and sending its confirmation again read the invitation first; it opens nothing here.
  "identidade.signUpFromInvitation": {
    kind: "loader",
    run: async (d) => {
      const made = (await fn(d, "identidade.signUpFromInvitation")(TOKEN, "Pessoa Viagens", "Senha-Forte1")) as {
        code: string;
      };
      expect(made.code).toBe("invitation_closed");
    },
  },
  "identidade.resendFromInvitation": { kind: "loader", run: (d) => fn(d, "identidade.resendFromInvitation")(TOKEN) },
  "identidade.foundFirm": {
    kind: "action",
    // The person is in a firm already: the command refuses inside its one transaction.
    run: async (d) => {
      const founded = (await fn(
        d,
        "identidade.foundFirm",
      )({
        invitation: randomUUID(),
        name: "Outro",
        function: "socio",
      })) as { ok: boolean; code?: string };
      expect(founded).toMatchObject({ ok: false, code: "already_in_firm" });
    },
  },
  "identidade.acceptInvitation": {
    kind: "action",
    run: async (d) => {
      const accepted = (await fn(d, "identidade.acceptInvitation")({ invitation: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(accepted).toMatchObject({ ok: false, code: "already_in_firm" });
    },
  },
  "identidade.invite": {
    kind: "action",
    run: async (d) => {
      const invited = (await fn(
        d,
        "identidade.invite",
      )({
        email: "convidada.viagens@exemplo.test",
        role: "member",
        function: "advogado",
      })) as { ok: boolean; data?: { token: string } };
      expect(invited.ok).toBe(true);
      expect(invited.data?.token).toMatch(/^[A-Za-z0-9_-]{32}$/u);
    },
  },
  "identidade.revokeInvitation": {
    kind: "action",
    run: async (d) => {
      const revoked = (await fn(d, "identidade.revokeInvitation")({ invitation: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(revoked).toMatchObject({ ok: false, code: "invitation_not_open" });
    },
  },
  "identidade.readTeam": { kind: "loader", run: (d, who) => fn(d, "identidade.readTeam")(who) },
  "identidade.setMemberFunction": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setMemberFunction")({ person: randomUUID(), function: "advogado" })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "not_a_member" });
    },
  },
  "identidade.setMemberRole": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setMemberRole")({ person: randomUUID(), role: "admin" })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "not_a_member" });
    },
  },
  "identidade.removeMember": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.removeMember")({ person: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "not_a_member" });
    },
  },
  "identidade.leaveFirm": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.leaveFirm")({})) as { ok: boolean; code?: string };
      expect(answer).toMatchObject({ ok: false, code: "owner_transfers_first" });
    },
  },
  "identidade.transferOwnership": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.transferOwnership")({ person: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "not_a_member" });
    },
  },
  // The settings: the person's own account, their registrations at the bar and, as titular, the firm's data.
  "identidade.readProfile": { kind: "loader", run: (d, who) => fn(d, "identidade.readProfile")(who) },
  "identidade.readMyDataRequest": { kind: "loader", run: (d, who) => fn(d, "identidade.readMyDataRequest")(who) },
  "identidade.exportMyData": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "identidade.exportMyData")({})) as { ok: boolean };
      expect(done.ok).toBe(true);
    },
  },
  "identidade.askMyDeletion": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "identidade.askMyDeletion")({ note: "" })) as { ok: boolean; code?: string };
      // Alone in the firm, the titular asks; with other people in it, the firm is handed over first (pgTAP).
      expect(done.ok).toBe(true);
    },
  },
  "identidade.withdrawMyDeletion": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "identidade.withdrawMyDeletion")({});
      expect(done).toMatchObject({ ok: true, data: { withdrawn: true } });
    },
  },
  "identidade.readPractice": { kind: "loader", run: (d, who) => fn(d, "identidade.readPractice")(who) },
  "identidade.readFirmProfile": { kind: "loader", run: (d, who) => fn(d, "identidade.readFirmProfile")(who) },
  "identidade.readSupportAccess": { kind: "loader", run: (d, who) => fn(d, "identidade.readSupportAccess")(who) },
  "identidade.readAccessTrail": { kind: "loader", run: (d, who) => fn(d, "identidade.readAccessTrail")(who, 1) },
  "identidade.readFirmConnections": { kind: "loader", run: (d, who) => fn(d, "identidade.readFirmConnections")(who) },
  "identidade.readFirmLetterhead": { kind: "loader", run: (d, who) => fn(d, "identidade.readFirmLetterhead")(who) },
  "identidade.beginConnection": {
    kind: "action",
    run: async (d) => {
      const started = (await fn(d, "identidade.beginConnection")({ provider: "simulador", label: "Viagens" })) as {
        ok: boolean;
      };
      expect(started.ok).toBe(true);
    },
  },
  "identidade.connectSignatureSimulator": {
    kind: "action",
    run: (d) =>
      withSimulator(async () => {
        const answer = (await fn(d, "identidade.connectSignatureSimulator")()) as { ok: boolean; code?: string };
        // With no VAULT_KEYS here the seal is refused after the start; with them, the stand-in is connected.
        expect(answer.ok || answer.code === "vault_unavailable").toBe(true);
      }),
  },
  "identidade.connectSignatureAccount": {
    kind: "action",
    run: async (d) => {
      // The permission is read first; with no vault, or with no address of the app (taken away here), nothing reaches
      // a platform.
      const before = process.env.APP_ORIGIN;
      delete process.env.APP_ORIGIN;
      try {
        const answer = (await fn(
          d,
          "identidade.connectSignatureAccount",
        )({
          method: "zapsign",
          sandbox: true,
          token: TOKEN,
        })) as { ok: boolean; code?: string };
        expect(answer.ok).toBe(false);
        expect(["vault_unavailable", "origin_missing", "not_allowed"]).toContain(answer.code);
      } finally {
        if (before !== undefined) process.env.APP_ORIGIN = before;
      }
    },
  },
  "identidade.disconnectConnection": {
    kind: "action",
    run: async (d) => {
      const ended = (await fn(d, "identidade.disconnectConnection")({ connection: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(ended).toMatchObject({ ok: false, code: "not_found" });
    },
  },
  "identidade.beginCustody": {
    kind: "action",
    run: async (d) => {
      const started = (await fn(
        d,
        "identidade.beginCustody",
      )({
        custody: "cloud_signature",
        provider: "psc.simulador",
        label: "Simulador",
      })) as { ok: boolean };
      expect(started.ok).toBe(true);
    },
  },
  "identidade.endCustody": {
    kind: "action",
    run: async (d) => {
      const ended = (await fn(d, "identidade.endCustody")({ connection: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(ended).toMatchObject({ ok: false, code: "not_found" });
    },
  },
  "identidade.grantSupportAccess": {
    kind: "action",
    run: async (d) => {
      const granted = (await fn(d, "identidade.grantSupportAccess")({ hours: 4, note: "Para ver a agenda" })) as {
        ok: boolean;
      };
      expect(granted.ok).toBe(true);
    },
  },
  "identidade.declineSupportRequest": {
    kind: "action",
    run: async (d) => {
      const declined = (await fn(d, "identidade.declineSupportRequest")({})) as { ok: boolean };
      expect(declined.ok).toBe(true);
    },
  },
  "identidade.endSupportAccess": {
    kind: "action",
    run: async (d) => {
      const ended = (await fn(d, "identidade.endSupportAccess")({})) as { ok: boolean };
      expect(ended.ok).toBe(true);
    },
  },
  "identidade.setMyProfile": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(
        d,
        "identidade.setMyProfile",
      )({ name: "Pessoa Viagens", timeZone: "America/Manaus" })) as {
        ok: boolean;
      };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.setMyWhatsapp": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setMyWhatsapp")({ phone: "(62) 99999-0001" })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.setMyNews": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setMyNews")({ on: false })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.setMyTeamWhatsapp": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setMyTeamWhatsapp")({ on: false })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.addBarRegistration": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(
        d,
        "identidade.addBarRegistration",
      )({ uf: "GO", number: "99001", kind: "principal" })) as {
        ok: boolean;
      };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.removeBarRegistration": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.removeBarRegistration")({ registration: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "registration_not_found" });
    },
  },
  "identidade.renameFirm": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.renameFirm")({ name: "Escritório Viagens" })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.clearTestData": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.clearTestData")({ word: "outra" })) as { ok: boolean; code?: string };
      expect(answer.ok).toBe(false);
    },
  },
  "identidade.confirmFirmOffice": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.confirmFirmOffice")({})) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.setFirmOffice": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(
        d,
        "identidade.setFirmOffice",
      )({
        postalCode: "74000-000",
        street: "Rua das Viagens",
        number: "10",
        complement: "",
        district: "Centro",
        city: "Goiânia",
        uf: "GO",
        email: "escritorio@exemplo.test",
        societyUf: "",
        societyNumber: "",
        cnpj: "",
        phone: "",
      })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  // The setups (parity ID-027 to ID-030): the firm's facts read in one transaction, each step saved in one.
  "identidade.readSetup": { kind: "loader", run: (d, who) => fn(d, "identidade.readSetup")(who) },
  "identidade.readFirmScripts": { kind: "loader", run: (d, who) => fn(d, "identidade.readFirmScripts")(who) },
  "identidade.readFirmPersonality": {
    kind: "loader",
    run: (d, who) => fn(d, "identidade.readFirmPersonality")(who),
  },
  "identidade.readSetupFacts": { kind: "loader", run: (d, who) => fn(d, "identidade.readSetupFacts")(who) },
  "identidade.saveOperation": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(
        d,
        "identidade.saveOperation",
      )({
        states: ["GO"],
        channels: ["indicacao"],
        monthlyCases: "ate_20",
        hoursFrom: "08:00",
        hoursTo: "18:00",
        saturdays: false,
        previousSystem: "nenhum",
        keepsFinance: null,
        areas: [{ lawArea: "civel", name: null }],
      })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.saveTeam": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.saveTeam")({ worksAlone: true, controladoria: null })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.setSigner": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setSigner")({ person: randomUUID(), signs: true })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "not_member" });
    },
  },
  "identidade.answerSetup": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.answerSetup")({})) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.askPersonality": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.askPersonality")({ change: "Mais formal.", site: null })) as {
        ok: boolean;
      };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.approvePersonality": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.approvePersonality")({ version: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "personality_not_found" });
    },
  },
  "identidade.savePersonality": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(
        d,
        "identidade.savePersonality",
      )({
        version: randomUUID(),
        profile: { tratamento: "voce", tom: "proximo", tamanho: "curtas" },
      })) as { ok: boolean; code?: string };
      expect(answer).toMatchObject({ ok: false, code: "personality_not_found" });
    },
  },
  "identidade.setFirmLogo": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setFirmLogo")({ file: randomUUID(), color: "#1f5fbf" })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  "identidade.setFirmLetterhead": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setFirmLetterhead")({ file: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  "identidade.confirmFirmLetterhead": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.confirmFirmLetterhead")({})) as { ok: boolean; code?: string };
      expect(answer).toMatchObject({ ok: false, code: "no_letterhead" });
    },
  },
  "identidade.removeFirmLetterhead": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.removeFirmLetterhead")({})) as { ok: boolean; data?: unknown };
      expect(answer).toMatchObject({ ok: true, data: { changed: false } });
    },
  },
  "identidade.setFirmColor": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.setFirmColor")({ color: "#1f5fbf" })) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  "identidade.askAreaScript": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.askAreaScript")({ area: randomUUID(), change: null })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "area_not_found" });
    },
  },
  "identidade.addAreaScriptPapers": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.addAreaScriptPapers")({ area: randomUUID(), files: [randomUUID()] })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "area_not_found" });
    },
  },
  "identidade.saveAreaScript": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.saveAreaScript")({ version: randomUUID(), script: {} })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "script_not_found" });
    },
  },
  "identidade.publishAreaScript": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.publishAreaScript")({ version: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "script_not_found" });
    },
  },
  "identidade.withdrawAreaScript": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(
        d,
        "identidade.withdrawAreaScript",
      )({ version: randomUUID(), reason: "Ficou errado." })) as { ok: boolean; code?: string };
      expect(answer).toMatchObject({ ok: false, code: "script_not_found" });
    },
  },
  "identidade.copyAreaScript": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.copyAreaScript")({ version: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(answer).toMatchObject({ ok: false, code: "script_not_found" });
    },
  },
  "identidade.answerMySetup": {
    kind: "action",
    run: async (d) => {
      const answer = (await fn(d, "identidade.answerMySetup")({})) as { ok: boolean };
      expect(answer.ok).toBe(true);
    },
  },
  // Each asks first whether the request is a support visit (one read): the sign-in service never runs in one.
  "identidade.myDevices": { kind: "loader", run: (d) => settle(fn(d, "identidade.myDevices")()) },
  "identidade.startNewDevice": { kind: "action", run: (d) => settle(fn(d, "identidade.startNewDevice")("add")) },
  "identidade.removeDevice": {
    kind: "action",
    run: (d) => settle(fn(d, "identidade.removeDevice")(randomUUID())),
  },
  "identidade.askNewEmail": {
    kind: "action",
    run: (d) => settle(fn(d, "identidade.askNewEmail")("nova@exemplo.test", "/settings")),
  },
  "identidade.setMyPhoto": {
    kind: "action",
    run: async (d) => {
      const answer = await fn(d, "identidade.setMyPhoto")({ file: randomUUID() });
      expect(answer).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  "identidade.removeMyPhoto": {
    kind: "action",
    run: async (d) => {
      const answer = await fn(d, "identidade.removeMyPhoto")({});
      expect(answer).toMatchObject({ ok: true, data: { changed: false } });
    },
  },
  "identidade.confirmNewDevice": {
    kind: "action",
    run: (d) => settle(fn(d, "identidade.confirmNewDevice")(randomUUID(), "123456", "swap")),
  },
  "identidade.teamActions": none("identidade.teamActions", "owner", { role: "member", is_me: false }),
  "identidade.answerChallenge": none("identidade.answerChallenge", "123456"),
  "identidade.confirmFactor": {
    kind: "action",
    run: (d) => settle(fn(d, "identidade.confirmFactor")(randomUUID(), "123456")),
  },
  "identidade.openLink": none("identidade.openLink", { code: "x", tokenHash: null, type: null }),
  "identidade.sendPasswordLink": none("identidade.sendPasswordLink", "viagens@exemplo.test"),
  "identidade.setNewPassword": {
    kind: "action",
    run: (d) => settle(fn(d, "identidade.setNewPassword")("Senha-Forte1")),
  },
  "identidade.signOut": none("identidade.signOut"),
  "identidade.startFactor": { kind: "action", run: (d) => settle(fn(d, "identidade.startFactor")()) },
  "identidade.gateFor": none("identidade.gateFor", { code: "ok", operator: false }, "/inicio"),
  "identidade.maskEmail": none("identidade.maskEmail", "viagens@exemplo.test"),
  "identidade.deviceOf": none("identidade.deviceOf", "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36"),
  "identidade.deviceName": none("identidade.deviceName", "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36"),
  "identidade.nameOk": none("identidade.nameOk", "Viagens"),
  "identidade.passwordMissing": none("identidade.passwordMissing", "Senha-Forte1"),
  "identidade.safeNext": none("identidade.safeNext", "/inicio"),
  "identidade.identityRefusal": none("identidade.identityRefusal", "failed"),
  "identidade.identityRefusals": none("identidade.identityRefusals", ["not_allowed"]),
  "identidade.identityWords": none("identidade.identityWords", "sign_out"),
  "identidade.identityTemplate": none("identidade.identityTemplate", "sign_out"),
  // The firm's own subscription: the titular saves who pays; with no plan on sale the checkout is refused inside its
  // first transaction, and each command that calls the provider reads first and refuses there with nothing to act on.
  "escritorio.readBilling": { kind: "loader", run: (d, who) => fn(d, "escritorio.readBilling")(who) },
  "escritorio.saveBillingProfile": {
    kind: "action",
    run: async (d) => {
      const saved = (await fn(
        d,
        "escritorio.saveBillingProfile",
      )({
        name: "Escritório Viagens A",
        document: "529.982.247-25",
        email: "pagar@viagens.test",
      })) as { ok: boolean };
      expect(saved.ok).toBe(true);
    },
  },
  "escritorio.startCheckout": {
    kind: "action",
    run: async (d) => {
      const started = (await fn(
        d,
        "escritorio.startCheckout",
      )({
        plan: "cortesia",
        cycle: "monthly",
        method: "pix",
      })) as { ok: boolean; code?: string };
      expect(started).toMatchObject({ ok: false, code: "plan_not_for_sale" });
    },
  },
  "escritorio.checkCoupon": {
    kind: "action",
    run: async (d) => {
      const checked = (await fn(d, "escritorio.checkCoupon")({ code: "NAOEXISTE" })) as { ok: boolean; code?: string };
      expect(checked).toMatchObject({ ok: false, code: "coupon_not_found" });
    },
  },
  "escritorio.simulateBilling": {
    kind: "action",
    run: async (d) => {
      const simulated = (await fn(d, "escritorio.simulateBilling")({ act: "pay" })) as { ok: boolean; code?: string };
      expect(simulated).toMatchObject({ ok: false, code: "no_subscription" });
    },
  },
  "escritorio.changePlan": {
    kind: "action",
    run: async (d) => {
      const changed = (await fn(d, "escritorio.changePlan")({ plan: "cortesia" })) as { ok: boolean; code?: string };
      expect(changed).toMatchObject({ ok: false, code: "no_subscription" });
    },
  },
  "escritorio.cancelSubscription": {
    kind: "action",
    run: async (d) => {
      const canceled = (await fn(d, "escritorio.cancelSubscription")({ reason: "price" })) as {
        ok: boolean;
        code?: string;
      };
      expect(canceled).toMatchObject({ ok: false, code: "no_subscription" });
    },
  },
  "escritorio.undoCancel": {
    kind: "action",
    run: async (d) => {
      const undone = (await fn(d, "escritorio.undoCancel")({})) as { ok: boolean; code?: string };
      expect(undone).toMatchObject({ ok: false, code: "no_subscription" });
    },
  },
  "escritorio.abandonCheckout": {
    kind: "action",
    run: async (d) => {
      const abandoned = (await fn(d, "escritorio.abandonCheckout")({})) as { ok: boolean; code?: string };
      expect(abandoned).toMatchObject({ ok: false, code: "no_subscription" });
    },
  },
  // The provider's webhook, kept by the server's role: an event of a subscription no firm has, kept once.
  "escritorio.receiveBillingEvent": {
    kind: "action",
    run: (d) =>
      fn(d, "escritorio.receiveBillingEvent")("fake", "PAYMENT_CREATED", {
        kind: "ignored",
        id: `evt_viagens_${randomUUID()}`,
        event: "PAYMENT_CREATED",
      }),
  },
  "escritorio.readPixCode": none("escritorio.readPixCode", "fake", "pay_viagens"),
  "escritorio.lastChargeDay": none("escritorio.lastChargeDay", "2099-04-10"),
  "escritorio.priceIn": none("escritorio.priceIn", { monthly_cents: 100, yearly_cents: null }, "monthly"),
  "escritorio.todayInBrasilia": none("escritorio.todayInBrasilia"),
  "escritorio.billingSimulated": none("escritorio.billingSimulated", "fake"),
  "escritorio.billingDay": none("escritorio.billingDay", "2099-04-10"),
  "escritorio.billingHas": none("escritorio.billingHas", "plan.title"),
  "escritorio.billingLastDay": none("escritorio.billingLastDay", "2099-04-10T03:00:00Z"),
  "escritorio.billingMoment": none("escritorio.billingMoment", "2099-04-10T12:00:00Z"),
  "escritorio.money": none("escritorio.money", 19900),
  "escritorio.billingRefusal": none("escritorio.billingRefusal", "failed"),
  "escritorio.billingRefusals": none("escritorio.billingRefusals", ["not_allowed"]),
  "escritorio.billingWords": none("escritorio.billingWords", "plan.title"),
  // The operator's: refused by admin for a person who is not an operator, inside the one transaction.
  "operador.readFoundingInvitations": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFoundingInvitations")(who)),
  },
  "operador.inviteFounder": {
    kind: "action",
    run: async (d) => {
      const invited = (await fn(d, "operador.inviteFounder")({ email: "fundar@exemplo.test", firm: "Viagens" })) as {
        ok: boolean;
        code?: string;
      };
      expect(invited).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.revokeFounding": {
    kind: "action",
    run: async (d) => {
      const revoked = (await fn(d, "operador.revokeFounding")({ invitation: randomUUID() })) as { ok: boolean };
      expect(revoked.ok).toBe(false);
    },
  },
  "operador.readDataRequests": { kind: "loader", run: (d, who) => settle(fn(d, "operador.readDataRequests")(who)) },
  "operador.declineDeletion": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "operador.declineDeletion",
      )({ request: randomUUID(), answer: "Falta encerrar a assinatura." });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readJobs": { kind: "loader", run: (d, who) => settle(fn(d, "operador.readJobs")(who)) },
  // The copies outside the vendor (F9; parity OP-033, OP-034): the operator's console, refused to a firm's person.
  "copias.readBackups": { kind: "loader", run: (d, who) => settle(fn(d, "copias.readBackups")(who)) },
  "copias.backupNow": { kind: "action", run: (d) => settle(fn(d, "copias.backupNow")({})) },
  "copias.backupLink": { kind: "action", run: (d) => settle(fn(d, "copias.backupLink")({ run: 1 })) },
  "copias.copiasWords": none("copias.copiasWords", "page.title"),
  "copias.copiasRefusal": none("copias.copiasRefusal", "backup_not_found"),
  "copias.copiasRefusals": none("copias.copiasRefusals"),
  "copias.sizeOf": none("copias.sizeOf", 1536),
  "copias.processUp": none("copias.processUp", null),
  "copias.reportWords": none("copias.reportWords", "passed"),
  "copias.drillLines": none(
    "copias.drillLines",
    {
      id: 1,
      state: "passed",
      started_at: "2099-01-02T07:30:00Z",
      finished_at: "2099-01-02T07:40:00Z",
      dump_at: "2099-01-02T06:00:00Z",
      storage: "memory",
      tables_expected: 3,
      tables_restored: 3,
      restore_errors: 0,
      isolation: { ok: true, firms: 2, tables: 3, closed: 0, leaks: [], failed: [] },
      erasures_replayed: 1,
      report: "passed",
    },
    (at: string) => at,
  ),
  "operador.retryDeadJobs": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "operador.retryDeadJobs")({ kind: "ops.email_send", code: "" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.discardDeadJobs": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "operador.discardDeadJobs",
      )({ kind: "ops.email_send", code: "", reason: "Já foi refeito" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readFirms": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFirms")(who, { filter: "all", search: "", page: 1 })),
  },
  "operador.readAuditEvents": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readAuditEvents")(who, { search: "", page: 1, firm: null })),
  },
  "operador.readAccessEvents": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readAccessEvents")(who, { search: "", page: 1 })),
  },
  "operador.readAccounts": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readAccounts")(who, { filter: "all", search: "", page: 1 })),
  },
  "operador.readFirmAccount": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFirmAccount")(who, randomUUID())),
  },
  "operador.readFirmMoney": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFirmMoney")(who, randomUUID())),
  },
  "operador.readFirmAccess": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFirmAccess")(who, randomUUID())),
  },
  "operador.readFirmOperation": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFirmOperation")(who, randomUUID())),
  },
  "operador.readFirmModules": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readFirmModules")(who, randomUUID())),
  },
  "operador.setFirmModule": {
    kind: "action",
    run: async (d) => {
      const given = (await fn(
        d,
        "operador.setFirmModule",
      )({
        firm: randomUUID(),
        module: "passageiro",
        on: true,
        note: "Contratou o módulo",
      })) as { ok: boolean; code?: string };
      expect(given).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.setTestFirm": {
    kind: "action",
    run: async (d) => {
      const marked = (await fn(
        d,
        "operador.setTestFirm",
      )({
        firm: randomUUID(),
        on: true,
        note: "Escritório de ensaio",
      })) as { ok: boolean; code?: string };
      expect(marked).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.setFirmStandIns": {
    kind: "action",
    run: async (d) => {
      const turned = (await fn(
        d,
        "operador.setFirmStandIns",
      )({
        firm: randomUUID(),
        on: false,
        note: "Escritório real em teste",
      })) as { ok: boolean; code?: string };
      expect(turned).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.openVisit": {
    kind: "action",
    run: async (d) => {
      const opened = (await fn(d, "operador.openVisit")({ user: randomUUID(), reason: "Ver o erro da agenda" })) as {
        ok: boolean;
        code?: string;
      };
      expect(opened).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.setOperator": {
    kind: "action",
    run: async (d) => {
      const given = (await fn(
        d,
        "operador.setOperator",
      )({
        user: randomUUID(),
        on: true,
        note: "Segunda operadora (D4)",
      })) as { ok: boolean; code?: string };
      expect(given).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.resetFactors": {
    kind: "action",
    run: async (d) => {
      const reset = (await fn(d, "operador.resetFactors")({ user: randomUUID(), reason: "Perdeu o aparelho" })) as {
        ok: boolean;
        code?: string;
      };
      expect(reset).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.setBlocked": {
    kind: "action",
    run: async (d) => {
      const blocked = (await fn(
        d,
        "operador.setBlocked",
      )({
        user: randomUUID(),
        blocked: true,
        reason: "Conta usada por outra pessoa",
      })) as { ok: boolean; code?: string };
      expect(blocked).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.requestSupportAccess": {
    kind: "action",
    run: async (d) => {
      const asked = (await fn(
        d,
        "operador.requestSupportAccess",
      )({
        firm: randomUUID(),
        reason: "Ver o erro da agenda",
      })) as { ok: boolean; code?: string };
      expect(asked).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.endVisit": {
    kind: "action",
    run: async (d) => {
      const ended = (await fn(d, "operador.endVisit")()) as { ok: boolean; code?: string };
      expect(ended).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readAccountDeletion": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readAccountDeletion")(who, randomUUID())),
  },
  "operador.deleteAccount": {
    kind: "action",
    run: async (d) => {
      const deleted = (await fn(
        d,
        "operador.deleteAccount",
      )({
        user: randomUUID(),
        email: "pessoa@exemplo.test",
        reason: "Pediu a exclusão por e-mail",
      })) as { ok: boolean; code?: string };
      expect(deleted).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readPlatformNumbers": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readPlatformNumbers")(who)),
  },
  "operador.readBillingPlans": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readBillingPlans")(who)),
  },
  "operador.savePlan": {
    kind: "action",
    run: async (d) => {
      const saved = (await fn(
        d,
        "operador.savePlan",
      )({
        key: "viagens",
        name: "Viagens",
        monthly: 100,
        yearly: null,
        onSale: true,
        limits: { assentos_max: 2 },
        position: 1,
      })) as { ok: boolean; code?: string };
      expect(saved).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.saveCoupon": {
    kind: "action",
    run: async (d) => {
      const saved = (await fn(
        d,
        "operador.saveCoupon",
      )({
        code: "ENSAIO10",
        percent: 10,
        amount: null,
        plans: [],
        charges: 3,
        maxUses: null,
        until: null,
        active: true,
        note: "Cupom de ensaio",
      })) as { ok: boolean; code?: string };
      expect(saved).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.suspendSubscription": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "operador.suspendSubscription",
      )({
        firm: randomUUID(),
        suspend: true,
        note: "Suspensão de ensaio",
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.giveCourtesy": {
    kind: "action",
    run: async (d) => {
      const given = (await fn(
        d,
        "operador.giveCourtesy",
      )({
        firm: randomUUID(),
        plan: "cortesia",
        until: null,
        note: "Cortesia de ensaio",
      })) as { ok: boolean; code?: string };
      expect(given).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.endCourtesy": {
    kind: "action",
    run: async (d) => {
      const ended = (await fn(d, "operador.endCourtesy")({ firm: randomUUID(), note: "Fim do ensaio" })) as {
        ok: boolean;
        code?: string;
      };
      expect(ended).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readAnnouncements": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readAnnouncements")(who)),
  },
  "operador.saveAnnouncement": {
    kind: "action",
    run: async (d) => {
      const saved = await fn(
        d,
        "operador.saveAnnouncement",
      )({ announcement: null, title: "Manutenção", body: "", level: "info", link: "", starts: null, ends: null });
      expect(saved).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.withdrawAnnouncement": {
    kind: "action",
    run: async (d) => {
      const gone = await fn(d, "operador.withdrawAnnouncement")({ announcement: randomUUID() });
      expect(gone).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readSettings": { kind: "loader", run: (d, who) => settle(fn(d, "operador.readSettings")(who)) },
  "operador.saveSetting": {
    kind: "action",
    run: async (d) => {
      const saved = await fn(d, "operador.saveSetting")({ key: "invitation_days", value: 7 });
      expect(saved).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.readPlatformWhatsapp": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readPlatformWhatsapp")(who)),
  },
  "operador.beginPlatformLink": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "operador.beginPlatformLink")({});
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.cancelPlatformLink": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "operador.cancelPlatformLink")({ link: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.disconnectPlatformNumber": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "operador.disconnectPlatformNumber")({});
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.saveSupportChannels": {
    kind: "action",
    run: async (d) => {
      const saved = await fn(d, "operador.saveSupportChannels")({ whatsapp: "", email: "" });
      expect(saved).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.settingRange": none("operador.settingRange", "invitation_days"),
  "operador.supportNumber": none("operador.supportNumber", ""),
  "operador.readConsentTerms": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "operador.readConsentTerms")(who)),
  },
  "operador.publishConsentTerm": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "operador.publishConsentTerm")({ key: "termos", title: "Termos", body: "x".repeat(60) });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "operador.operatorRefusal": none("operador.operatorRefusal", "failed"),
  "operador.usageTotals": none("operador.usageTotals", []),
  "operador.cadence": none("operador.cadence", 3600),
  "operador.firmsLine": none("operador.firmsLine", ["Um escritório"]),
  "operador.jobName": none("operador.jobName", "ops.email_send"),
  "operador.keptFor": none("operador.keptFor", { months: 12, days: null }),
  "operador.lasted": none("operador.lasted", 40),
  "operador.usageName": none("operador.usageName", "conta.criada", "Uma conta"),
  "operador.operatorRefusals": none("operador.operatorRefusals", ["reason_invalid"]),
  "operador.operatorWords": none("operador.operatorWords", "console.title"),
  // What OneJur decides alone: the firm's owner reads every decision and changes one in one transaction.
  "ia.readFirmAutonomy": { kind: "loader", run: (d, who) => fn(d, "ia.readFirmAutonomy")(who) },
  "ia.readApprovals": { kind: "loader", run: (d, who) => settle(fn(d, "ia.readApprovals")(who, 1)) },
  "ia.decideApproval": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "ia.decideApproval")({ approval: randomUUID(), verdict: "rejected", output: null, note: "Errado." }),
      ),
  },
  "ia.setAutonomy": {
    kind: "action",
    run: async (d) => {
      const set = (await fn(
        d,
        "ia.setAutonomy",
      )({ decision: "document_check", mode: "sampled", samplePercent: 30 })) as {
        ok: boolean;
      };
      expect(set.ok).toBe(true);
    },
  },
  "ia.groupDecisions": none("ia.groupDecisions", [
    { stage: "documentos", position: 210, module_key: null, module_name: null },
  ]),
  "ia.isAutonomyMode": none("ia.isAutonomyMode", "auto"),
  "ia.iaHas": none("ia.iaHas", "autonomy.title"),
  "ia.iaRefusal": none("ia.iaRefusal", "failed"),
  "ia.iaRefusals": none("ia.iaRefusals", ["mode_invalid"]),
  "ia.iaWords": none("ia.iaWords", "autonomy.title"),
  // The versions of a module: a person of a firm is refused by admin inside the operator's one transaction.
  "ia.readModuleVersions": { kind: "loader", run: (d, who) => settle(fn(d, "ia.readModuleVersions")(who)) },
  "ia.draftModuleVersion": {
    kind: "action",
    run: async (d) => {
      const drafted = (await fn(d, "ia.draftModuleVersion")({ module: "passageiro", note: "Uma versão" })) as {
        ok: boolean;
        code?: string;
      };
      expect(drafted).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "ia.publishModuleVersion": {
    kind: "action",
    run: async (d) => {
      const published = (await fn(d, "ia.publishModuleVersion")({ version: randomUUID() })) as { ok: boolean };
      expect(published.ok).toBe(false);
    },
  },
  "ia.withdrawModuleVersion": {
    kind: "action",
    run: async (d) => {
      const withdrawn = (await fn(d, "ia.withdrawModuleVersion")({ version: randomUUID(), reason: "Um defeito" })) as {
        ok: boolean;
      };
      expect(withdrawn.ok).toBe(false);
    },
  },
  "ia.discardModuleVersion": {
    kind: "action",
    run: async (d) => {
      const discarded = (await fn(d, "ia.discardModuleVersion")({ version: randomUUID() })) as { ok: boolean };
      expect(discarded.ok).toBe(false);
    },
  },
  "ia.draftOf": none("ia.draftOf", { versions: [] }),
  "ia.latestPublished": none("ia.latestPublished", { versions: [] }),
  "ia.manifestChanges": none("ia.manifestChanges", null, { documents: {}, prompts: {}, pieces: {} }),
  // The console of AI: a person of a firm is refused by admin; the operator's acts refuse anyone else.
  "ia.readAiConsole": { kind: "loader", run: (d, who) => settle(fn(d, "ia.readAiConsole")(who)) },
  "ia.readFirmAiMonth": { kind: "loader", run: (d, who) => settle(fn(d, "ia.readFirmAiMonth")(who, randomUUID())) },
  "ia.setTaskCeiling": {
    kind: "action",
    run: async (d) => {
      const set = (await fn(
        d,
        "ia.setTaskCeiling",
      )({
        task: "caso.documento.leitura",
        ceiling: "approval",
        percent: null,
        note: "Uma medida que caiu",
      })) as { ok: boolean; code?: string };
      expect(set).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "ia.holdDecision": {
    kind: "action",
    run: async (d) => {
      const held = (await fn(
        d,
        "ia.holdDecision",
      )({
        decision: "documento_conferencia",
        hold: true,
        note: "Uma medida que caiu",
      })) as { ok: boolean };
      expect(held.ok).toBe(false);
    },
  },
  "ia.setUsdBrl": {
    kind: "action",
    run: async (d) => {
      const set = (await fn(d, "ia.setUsdBrl")({ rate: 5.4, note: "O câmbio do dia" })) as { ok: boolean };
      expect(set.ok).toBe(false);
    },
  },
  "ia.setAiPrice": {
    kind: "action",
    run: async (d) => {
      const set = (await fn(
        d,
        "ia.setAiPrice",
      )({
        model: "claude-haiku-5-5",
        in: 1,
        out: 5,
        cacheRead: null,
        cacheWrite: null,
        source: "https://exemplo.test/precos",
        note: "O preço do dia",
      })) as { ok: boolean };
      expect(set.ok).toBe(false);
    },
  },
  "ia.approvedAsCame": none("ia.approvedAsCame", { task: "x", approved: 1, edited: 0, rejected: 0, returned: 0 }),
  "ia.dollars": none("ia.dollars", 1_000_000),
  "ia.reais": none("ia.reais", 1_000_000, 5.4),
  "ia.everyDay": none("ia.everyDay", [], "2026-12-01", "2026-12-02"),
  // A task's texts and the executor's check: a person of a firm is refused by admin.
  "ia.readAiTask": { kind: "loader", run: (d, who) => settle(fn(d, "ia.readAiTask")(who, "caso.relato.cronologia")) },
  "ia.writePromptVersion": {
    kind: "action",
    run: async (d) => {
      const written = (await fn(
        d,
        "ia.writePromptVersion",
      )({
        task: "caso.relato.cronologia",
        module: null,
        provider: "anthropic",
        model: "claude-opus-5-5",
        effort: "low",
        maxTokens: 2048,
        systemPrompt: "Um texto",
        outputSchema: { type: "object" },
        note: "Uma nota de teste",
      })) as { ok: boolean; code?: string };
      expect(written).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "ia.requestAiCheck": {
    kind: "action",
    run: async (d) => {
      const asked = (await fn(d, "ia.requestAiCheck")({ firm: randomUUID() })) as { ok: boolean };
      expect(asked.ok).toBe(false);
    },
  },
  // The reading of a document: a file that does not exist is refused inside the command's one transaction; the
  // reading of another firm (or none) is read in the loader's one.
  "ia.requestReading": {
    kind: "action",
    run: async (d) => {
      const asked = (await fn(d, "ia.requestReading")({ fileId: randomUUID(), reading: "identity" })) as {
        ok: boolean;
        code?: string;
      };
      expect(asked).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  "ia.readDocumentRead": { kind: "loader", run: (d, who) => fn(d, "ia.readDocumentRead")(who, randomUUID()) },
  "ia.readingWords": none("ia.readingWords"),
  "ia.readingDown": none("ia.readingDown", "2099-01-01T12:00:00Z"),
  "ia.inForce": none("ia.inForce", { versions: [] }, null),
  "ia.schemaLost": none("ia.schemaLost", { type: "object" }, { type: "object" }),
  "ia.lostAgainstInForce": none("ia.lostAgainstInForce", { versions: [] }, { type: "object" }),
  "casos.readCaseChoices": { kind: "loader", run: (d, who) => fn(d, "casos.readCaseChoices")(who) },
  "casos.readCases": {
    kind: "loader",
    run: (d, who) =>
      fn(d, "casos.readCases")(who, { view: "abertos", area: null, type: null, query: "Viagens", page: 1, size: 25 }),
  },
  "casos.readCaseTimeline": {
    kind: "loader",
    run: (d, who) => fn(d, "casos.readCaseTimeline")(who, randomUUID(), null),
  },
  "casos.readCaseTop": { kind: "loader", run: (d, who) => fn(d, "casos.readCaseTop")(who, randomUUID()) },
  "casos.readPeople": {
    kind: "loader",
    run: (d, who) => fn(d, "casos.readPeople")(who, { view: "todos", query: "Viagens", page: 1, size: 25 }),
  },
  "casos.readPerson": { kind: "loader", run: (d, who) => fn(d, "casos.readPerson")(who, randomUUID()) },
  "casos.searchEverything": { kind: "loader", run: (d, who) => fn(d, "casos.searchEverything")(who, "Viagens") },
  "casos.savePerson": {
    kind: "action",
    run: async (d) => {
      const saved = (await fn(
        d,
        "casos.savePerson",
      )({ person: { full_name: "Pessoa Viagens", cpf: "12345678900" } })) as { ok: boolean };
      expect(saved.ok).toBe(false);
    },
  },
  "casos.setPersonMarketing": {
    kind: "action",
    run: async (d) => {
      const set = (await fn(d, "casos.setPersonMarketing")({ person: randomUUID(), off: true, how: "phone" })) as {
        ok: boolean;
        code?: string;
      };
      expect(set).toMatchObject({ ok: false, code: "person_not_found" });
    },
  },
  "casos.casesImportWords": none("casos.casesImportWords"),
  "casos.readImport": { kind: "loader", run: (d, who) => fn(d, "casos.readImport")(who) },
  "casos.readDjenLawsuits": { kind: "loader", run: (d, who) => settle(fn(d, "casos.readDjenLawsuits")(who)) },
  "casos.readImportLines": { kind: "loader", run: (d, who) => fn(d, "casos.readImportLines")(who, randomUUID()) },
  "casos.readKnownLawsuits": {
    kind: "loader",
    run: (d, who) => fn(d, "casos.readKnownLawsuits")(who, ["50001236020998090051"]),
  },
  "casos.startImport": {
    kind: "action",
    run: async (d) => {
      const started = (await fn(d, "casos.startImport")({ source: "Viagens", file: "", total: 0 })) as {
        ok: boolean;
        code?: string;
      };
      expect(started.ok).toBe(false);
    },
  },
  "casos.addImportLines": {
    kind: "action",
    run: async (d) => {
      const added = (await fn(d, "casos.addImportLines")({ batch: randomUUID(), lines: [] })) as { ok: boolean };
      expect(added.ok).toBe(false);
    },
  },
  "casos.commitImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.commitImport")({ batch: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "casos.revertImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.revertImport")({ batch: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "casos.discardImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.discardImport")({ batch: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "casos.casesDeadlinesImportWords": none("casos.casesDeadlinesImportWords"),
  "casos.previousDayDifference": none("casos.previousDayDifference", "2099-03-20", "2099-03-24"),
  "casos.readDeadlineImport": { kind: "loader", run: (d, who) => fn(d, "casos.readDeadlineImport")(who) },
  "casos.previewDeadlineImport": {
    kind: "loader",
    run: (d, who) => fn(d, "casos.previewDeadlineImport")(who, [DEADLINE_LINE]),
  },
  "casos.bringDeadlines": {
    kind: "action",
    run: async (d) => {
      // A line whose number is none: the spreadsheet is kept with it refused and counted, and nothing else.
      const brought = (await fn(
        d,
        "casos.bringDeadlines",
      )({ source: "Viagens", file: "", lines: [DEADLINE_LINE] })) as {
        ok: boolean;
      };
      expect(brought.ok).toBe(true);
    },
  },
  "casos.keepPreviousDay": {
    kind: "action",
    run: async (d) => {
      const kept = (await fn(d, "casos.keepPreviousDay")({ deadline: randomUUID() })) as { ok: boolean; code?: string };
      expect(kept).toMatchObject({ ok: false, code: "deadline_not_found" });
    },
  },
  "casos.openCaseFor": {
    kind: "action",
    run: async (d) => {
      const opened = (await fn(d, "casos.openCaseFor")({ area: randomUUID(), person: randomUUID(), note: "" })) as {
        ok: boolean;
        code?: string;
      };
      expect(opened.ok).toBe(false);
    },
  },
  "casos.openCase": {
    kind: "action",
    run: async (d) => {
      const opened = (await fn(
        d,
        "casos.openCase",
      )({
        area: randomUUID(),
        person: { full_name: "Viagens Exemplo" },
        // One field read, as the form sends it: a mark of some fields only, never of all.
        read: { full_name: { document: randomUUID(), kind: "identity" } },
      })) as { ok: boolean; code?: string };
      expect(opened).toMatchObject({ ok: false, code: "area_not_found" });
    },
  },
  "casos.readLinkView": { kind: "loader", run: (d) => fn(d, "casos.readLinkView")(TOKEN, true) },
  "casos.makeClientLink": {
    kind: "action",
    run: async (d) => {
      const made = (await fn(d, "casos.makeClientLink")({ case: randomUUID() })) as { ok: boolean; code?: string };
      expect(made).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "casos.markLinkSent": {
    kind: "action",
    run: async (d) => {
      const sent = (await fn(d, "casos.markLinkSent")({ case: randomUUID(), how: "copied" })) as {
        ok: boolean;
        code?: string;
      };
      expect(sent).toMatchObject({ ok: false, code: "link_not_found" });
    },
  },
  "casos.endClientLink": {
    kind: "action",
    run: async (d) => {
      const ended = (await fn(d, "casos.endClientLink")({ case: randomUUID() })) as { ok: boolean; code?: string };
      expect(ended).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "casos.readCaseDocuments": { kind: "loader", run: (d, who) => fn(d, "casos.readCaseDocuments")(who, randomUUID()) },
  "casos.decideDocument": {
    kind: "action",
    run: async (d) => {
      const decided = (await fn(d, "casos.decideDocument")({ document: randomUUID(), accept: true })) as {
        ok: boolean;
        code?: string;
      };
      expect(decided).toMatchObject({ ok: false, code: "document_not_found" });
    },
  },
  "casos.readCasePapers": { kind: "loader", run: (d, who) => fn(d, "casos.readCasePapers")(who, randomUUID()) },
  "casos.retryPaper": {
    kind: "action",
    run: async (d) => {
      const tried = (await fn(d, "casos.retryPaper")({ paper: randomUUID() })) as { ok: boolean; code?: string };
      expect(tried).toMatchObject({ ok: false, code: "paper_not_found" });
    },
  },
  "casos.cancelPaper": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.cancelPaper")({ paper: randomUUID(), reason: "Não é mais preciso." })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "paper_not_found" });
    },
  },
  "casos.sendForSignature": {
    kind: "action",
    run: async (d) => {
      const sent = (await fn(d, "casos.sendForSignature")({ paper: randomUUID() })) as { ok: boolean; code?: string };
      expect(sent).toMatchObject({ ok: false, code: "paper_not_found" });
    },
  },
  "casos.cancelSignature": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.cancelSignature",
      )({
        envelope: randomUUID(),
        reason: "O cliente pediu outro e-mail.",
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "signature_not_found" });
    },
  },
  "casos.refreshSignature": {
    kind: "action",
    run: async (d) => {
      const asked = (await fn(d, "casos.refreshSignature")({ envelope: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(asked).toMatchObject({ ok: false, code: "signature_not_found" });
    },
  },
  "casos.readSimulator": {
    kind: "loader",
    run: async (d) => {
      expect(await fn(d, "casos.readSimulator")("sim_nenhumEnvelopeAqui0")).toBeNull();
    },
  },
  "casos.answerSimulator": {
    kind: "action",
    run: (d) =>
      withSimulator(async () => {
        const answer = (await fn(d, "casos.answerSimulator")("sim_nenhumEnvelopeAqui0", 1, "sign")) as {
          ok: boolean;
          code?: string;
        };
        expect(answer).toMatchObject({ ok: false, code: "simulated_not_found" });
      }),
  },
  "casos.receiveSignatureHook": {
    kind: "action",
    run: async (d) => {
      // A delivery about no open envelope is answered and forgotten, in the one transaction of the server role.
      const outcome = await fn(d, "casos.receiveSignatureHook")("zapsign", randomUUID(), () => true);
      expect(outcome).toBe("unknown");
    },
  },
  "casos.startLinkUpload": {
    kind: "loader",
    run: async (d) => {
      const started = (await fn(d, "casos.startLinkUpload")(TOKEN, {
        need: randomUUID(),
        name: "rg.jpg",
        mime: "image/jpeg",
        bytes: 1000,
      })) as { ok: boolean; code?: string };
      expect(started).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.finishLinkUpload": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.finishLinkUpload")(TOKEN, randomUUID())) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.sayNotHave": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.sayNotHave")(TOKEN, randomUUID())) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.writeLinkAccount": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.writeLinkAccount")(TOKEN, "Um relato de quem não tem link.")) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.startLinkAccountAudio": {
    kind: "loader",
    run: async (d) => {
      const started = (await fn(d, "casos.startLinkAccountAudio")(TOKEN, {
        name: "relato.ogg",
        mime: "audio/ogg",
        bytes: 1000,
      })) as { ok: boolean; code?: string };
      expect(started).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.finishLinkAccountAudio": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.finishLinkAccountAudio")(TOKEN, randomUUID())) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.answerLinkPieceFacts": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.answerLinkPieceFacts")(TOKEN, { answer: "confirmed" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.answerLinkOrder": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.answerLinkOrder")(TOKEN, { answer: "confirmed" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.answerLinkQuestion": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.answerLinkQuestion")(TOKEN, { question: randomUUID(), text: "Banco" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.stopLinkNotices": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.stopLinkNotices")(TOKEN, { stop: true })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.chooseLinkMarketing": {
    kind: "loader",
    run: async (d) => {
      const done = (await fn(d, "casos.chooseLinkMarketing")(TOKEN, { off: true })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "link_closed" });
    },
  },
  "casos.erasePerson": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.erasePerson")({ person: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "casos.exportPerson": {
    kind: "action",
    run: async (d, who) => {
      expect(await fn(d, "casos.exportPerson")(who, randomUUID())).toBeNull();
    },
  },
  "casos.answerForClient": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.answerForClient",
      )({ case: randomUUID(), question: randomUUID(), text: "Banco" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "casos.goOnWithoutAnswers": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.goOnWithoutAnswers")({ case: randomUUID() })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "casos.readCaseAccounts": { kind: "loader", run: (d, who) => fn(d, "casos.readCaseAccounts")(who, randomUUID()) },
  "casos.writeAccount": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.writeAccount",
      )({ case: randomUUID(), text: "Um relato de um caso que não existe." })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "casos.startAccountAudio": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.startAccountAudio",
      )({
        case: randomUUID(),
        name: "relato.ogg",
        mime: "audio/ogg",
        bytes: 1000,
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "casos.finishAccountAudio": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.finishAccountAudio")({ file: randomUUID() })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  "casos.startCaseUpload": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.startCaseUpload",
      )({
        need: randomUUID(),
        name: "rg.jpg",
        mime: "image/jpeg",
        bytes: 1000,
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "need_not_found" });
    },
  },
  "casos.finishCaseUpload": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.finishCaseUpload")({ file: randomUUID() })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
  "casos.decideOrder": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.decideOrder")({ case: randomUUID(), verdict: "approved" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "case_not_found" });
    },
  },
  "atendimento.readWhatsapp": { kind: "loader", run: (d, who) => fn(d, "atendimento.readWhatsapp")(who) },
  "atendimento.readInbox": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readInbox")(who, "todas", 1, randomUUID()),
  },
  "atendimento.readWhatsappSimulator": {
    kind: "loader",
    run: (d) => fn(d, "atendimento.readWhatsappSimulator")("sim-00000000", "5562999990000"),
  },
  "atendimento.connectWhatsappSimulator": none("atendimento.connectWhatsappSimulator"),

  "atendimento.disconnectWhatsapp": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.disconnectWhatsapp")({ number: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.sendMessage": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.sendMessage")({ conversation: randomUUID(), body: "Oi" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "conversation_not_found" });
    },
  },
  "atendimento.passConversation": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.passConversation",
      )({
        conversation: randomUUID(),
        to: randomUUID(),
        note: "",
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "pass_person" });
    },
  },
  "atendimento.holdConversation": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.holdConversation")({ conversation: randomUUID(), hold: "take" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "conversation_not_found" });
    },
  },
  "atendimento.receiveDelivery": none("atendimento.receiveDelivery", "meta", "{}", null),

  "atendimento.simulateClient": none("atendimento.simulateClient", {
    phoneNumberId: "sim-00000000",
    phone: "5562999990000",
    name: "Viagens",
    text: "Oi",
  }),

  "atendimento.simulateClientFile": none("atendimento.simulateClientFile", {
    phoneNumberId: "sim-00000000",
    phone: "5562999990000",
    name: "Viagens",
    fileName: "a.pdf",
    mime: "application/pdf",
    bytes: new Uint8Array(),
    caption: "",
  }),

  "atendimento.readQuickReplies": { kind: "loader", run: (d, who) => fn(d, "atendimento.readQuickReplies")(who) },
  "biblioteca.readLibrary": { kind: "loader", run: (d, who) => fn(d, "biblioteca.readLibrary")(who, null) },
  "biblioteca.saveSource": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "biblioteca.saveSource",
      )({
        id: null,
        citation: "Súmula 387",
        title: "Súmula de ninguém",
        quote: "",
        quoteBefore: "",
        sourceUrl: "https://www.stj.jus.br",
        note: "",
        inForceFrom: null,
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "citation_no_issuer" });
    },
  },
  "biblioteca.retireSource": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "biblioteca.retireSource")({ id: randomUUID(), reason: "Mudou a redação." })) as {
        ok: boolean;
        code?: string;
      };
      expect(["source_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "biblioteca.readModel": { kind: "loader", run: (d, who) => fn(d, "biblioteca.readModel")(who, randomUUID(), null) },
  "biblioteca.saveModel": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "biblioteca.saveModel",
      )({
        id: null,
        name: "Procuração",
        document: "procuracao",
        proceedingKind: null,
        pieceKind: null,
        area: null,
        module: null,
        problem: null,
        body: "[[OUTORGANTE]] nomeia [[JUIZO]] seu procurador.",
        isDefault: false,
        fromPlatform: null,
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "model_marks" });
    },
  },
  "biblioteca.removeModel": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "biblioteca.removeModel")({ id: randomUUID() })) as { ok: boolean; code?: string };
      expect(["model_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "biblioteca.requestModelImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "biblioteca.requestModelImport",
      )({
        fileId: randomUUID(),
        expected: null,
        module: null,
      })) as { ok: boolean; code?: string };
      expect(["file_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "biblioteca.answerModelImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "biblioteca.answerModelImport")({ id: randomUUID(), answers: ["Sim"] })) as {
        ok: boolean;
        code?: string;
      };
      expect(["model_import_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "biblioteca.saveModelImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "biblioteca.saveModelImport",
      )({ id: randomUUID(), name: "Modelo", isDefault: false })) as {
        ok: boolean;
        code?: string;
      };
      expect(["model_import_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "biblioteca.dismissModelImport": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "biblioteca.dismissModelImport")({ id: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(["model_import_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "biblioteca.readPlatformContent": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "biblioteca.readPlatformContent")(who)),
  },
  "biblioteca.savePlatformModel": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "biblioteca.savePlatformModel",
      )({
        id: null,
        name: "Procuração",
        document: "procuracao",
        proceedingKind: null,
        pieceKind: null,
        module: null,
        body: "[[OUTORGANTE]] nomeia os advogados do escritório.",
        instructions: "",
        isDefault: false,
        provisional: true,
      });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "biblioteca.retirePlatformModel": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "biblioteca.retirePlatformModel")({ id: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "biblioteca.savePlatformSource": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "biblioteca.savePlatformSource",
      )({
        citation: "art. 14 do CDC",
        title: "CDC, art. 14",
        quote: "",
        quoteBefore: "",
        sourceUrl: "https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm",
        note: "",
        inForceFrom: null,
        module: null,
      });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "biblioteca.retirePlatformSource": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "biblioteca.retirePlatformSource")({ key: "lei::8078#14", reason: "Revista." });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "casos.readCaseLawsuits": { kind: "loader", run: (d, who) => fn(d, "casos.readCaseLawsuits")(who, randomUUID()) },
  "casos.decideLawsuitSystem": {
    kind: "action",
    run: (d) => settle(fn(d, "casos.decideLawsuitSystem")({ id: randomUUID(), approve: true, reason: "" })),
  },
  "casos.nameLawsuitSystem": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "casos.nameLawsuitSystem")({ id: randomUUID(), system: "eproc", reason: "O juizado passou ao eproc" }),
      ),
  },
  "casos.confirmLawsuitClass": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "casos.confirmLawsuitClass",
        )({ id: randomUUID(), className: "Procedimento Comum Cível", subject: "Dano moral" }),
      ),
  },
  "casos.saveLawsuit": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.saveLawsuit",
      )({
        id: randomUUID(),
        court: "TJGO",
        comarca: "Goiânia",
        unit: "",
        kind: "juizado",
        forumBasis: "other",
        forumCity: "Goiânia",
        forumUf: "GO",
        forumReason: "curto",
        opponents: [],
        subject: "",
        claimants: [],
        lawyers: [],
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "forum_reason_required" });
    },
  },
  "casos.readCasePieces": { kind: "loader", run: (d, who) => fn(d, "casos.readCasePieces")(who, randomUUID()) },
  "casos.requestPiece": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.requestPiece")({ lawsuit: randomUUID() })) as { ok: boolean; code?: string };
      expect(["lawsuit_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.startPieceSend": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.startPieceSend",
      )({
        lawsuit: randomUUID(),
        name: "inicial.pdf",
        mime: "application/pdf",
        bytes: 1000,
      })) as { ok: boolean; code?: string };
      expect(["lawsuit_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.finishPieceSend": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.finishPieceSend")({ lawsuit: randomUUID(), file: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(["lawsuit_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.startAttachment": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.startAttachment",
      )({
        lawsuit: randomUUID(),
        name: "prova.pdf",
        mime: "application/pdf",
        bytes: 1000,
      })) as { ok: boolean; code?: string };
      expect(["lawsuit_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.finishAttachment": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.finishAttachment")({ lawsuit: randomUUID(), file: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(["lawsuit_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.removeAttachment": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.removeAttachment")({ attachment: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(["attachment_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.revisePiece": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.revisePiece")({ piece: randomUUID(), note: "Mude o pedido." })) as {
        ok: boolean;
        code?: string;
      };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.savePiece": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.savePiece")({ piece: randomUUID(), body: "Texto." })) as {
        ok: boolean;
        code?: string;
      };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.assumePieceSources": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "casos.assumePieceSources",
      )({
        piece: randomUUID(),
        version: 1,
        hash: "a".repeat(64),
        keys: ["lei::8078#14"],
      })) as { ok: boolean; code?: string };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.waivePieceFacts": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.waivePieceFacts")({ piece: randomUUID(), reason: "Conferido em pessoa." })) as {
        ok: boolean;
        code?: string;
      };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.discardPiece": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.discardPiece")({ piece: randomUUID(), reason: "O cliente desistiu." })) as {
        ok: boolean;
        code?: string;
      };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.reopenPiece": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.reopenPiece")({ piece: randomUUID() })) as { ok: boolean; code?: string };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "casos.approvePiece": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "casos.approvePiece")({ piece: randomUUID(), version: 1, hash: "a".repeat(64) })) as {
        ok: boolean;
        code?: string;
      };
      expect(["piece_not_found", "not_allowed"]).toContain(done.code);
    },
  },
  "tribunais.readFirmPublications": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readFirmPublications")(who, "triar", null)),
  },
  "tribunais.readFirmDeadlines": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readFirmDeadlines")(who, "proximos")),
  },
  "tribunais.readCaseCourt": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readCaseCourt")(who, randomUUID())),
  },
  "tribunais.triagePublication": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.triagePublication")({ publication: randomUUID(), category: "prazo" })),
  },
  "tribunais.ackPublication": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.ackPublication")({ publication: randomUUID() })),
  },
  "tribunais.settlePublicationDeadline": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.settlePublicationDeadline",
        )({ publication: randomUUID(), deadline: null, reason: "Não abre." }),
      ),
  },
  "tribunais.readDjenNow": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.readDjenNow")({ registration: null })),
  },
  "tribunais.saveDeadline": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveDeadline",
        )({
          lawsuit: randomUUID(),
          act: "replica",
          title: "",
          days: null,
          counting: null,
          startOn: "2099-03-02",
          publication: null,
        }),
      ),
  },
  "tribunais.confirmDeadline": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.confirmDeadline")({ deadline: randomUUID(), day: "2099-03-24", reason: "" })),
  },
  "tribunais.closeDeadline": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.closeDeadline")({ deadline: randomUUID(), how: "done", reason: "" })),
  },
  "tribunais.recountDeadline": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.recountDeadline")({ deadline: randomUUID(), portalOn: null })),
  },
  "tribunais.handleExtensionCall": none("tribunais.handleExtensionCall", {
    method: "GET",
    path: ["situacao"],
    authorization: null,
    version: null,
    body: null,
  }),
  "tribunais.standInCourtAnswer": none(
    "tribunais.standInCourtAnswer",
    "GET",
    new URL("http://localhost/tribunal-substituto"),
    null,
    "/tribunal-substituto",
  ),
  "tribunais.startExtensionLink": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.startExtensionLink")({})),
  },
  "tribunais.endExtensionLink": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.endExtensionLink")({ link: randomUUID() })),
  },
  "tribunais.giveBatchCode": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.giveBatchCode")({ batch: randomUUID(), code: "123456" })),
  },
  "tribunais.confirmSubmission": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.confirmSubmission")({ submission: randomUUID() })),
  },
  "tribunais.submissionNotFiled": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.submissionNotFiled")({ submission: randomUUID() })),
  },
  "tribunais.decideFact": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.decideFact")({ fact: randomUUID(), how: "confirm", reason: "" })),
  },
  "tribunais.reopenCase": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.reopenCase")({ case: randomUUID() })),
  },
  "tribunais.saveHearing": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveHearing",
        )({
          lawsuit: randomUUID(),
          hearing: null,
          kind: "conciliacao",
          day: "2099-03-10",
          time: "14:00",
          mode: "presencial",
          place: "Fórum",
          link: "",
        }),
      ),
  },
  "tribunais.setHearingAttendee": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.setHearingAttendee",
        )({
          hearing: randomUUID(),
          user: null,
          contact: null,
          name: "Paulo Audiencista",
          phone: "62988887777",
        }),
      ),
  },
  "tribunais.saveHearingResult": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveHearingResult",
        )({
          hearing: randomUUID(),
          result: "sem_acordo",
          note: "",
          settlementCents: null,
          settlementDueOn: null,
        }),
      ),
  },
  "tribunais.saveSession": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveSession",
        )({
          lawsuit: randomUUID(),
          sessionKind: "virtual",
          day: "2099-04-20",
          hour: "",
          pautaOn: null,
        }),
      ),
  },
  "tribunais.setSessionOral": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.setSessionOral")({ session: randomUUID(), oral: "registered" })),
  },
  "tribunais.requestPackage": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.requestPackage")({ lawsuit: randomUUID() })),
  },
  "tribunais.askPackageSign": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.askPackageSign")({ package: randomUUID() })),
  },
  "tribunais.saveReceipt": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveReceipt",
        )({
          lawsuit: randomUUID(),
          number: "0000001-88.2099.8.09.0001",
          day: "2099-03-02",
          before: false,
        }),
      ),
  },
  "tribunais.readFirmXray": { kind: "loader", run: (d, who) => settle(fn(d, "tribunais.readFirmXray")(who)) },
  "tribunais.askFirmXray": { kind: "action", run: (d) => settle(fn(d, "tribunais.askFirmXray")({})) },
  "tribunais.readHearingContacts": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readHearingContacts")(who)),
  },
  "tribunais.saveHearingContact": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "tribunais.saveHearingContact")({ contact: randomUUID(), name: "Ana Teste", phone: "62999990000" })),
  },
  "tribunais.removeHearingContact": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.removeHearingContact")({ contact: randomUUID() })),
  },
  "tribunais.readFilingProfile": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readFilingProfile")(who)),
  },
  "tribunais.readFilingQueue": { kind: "loader", run: (d, who) => settle(fn(d, "tribunais.readFilingQueue")(who)) },
  "tribunais.readCourseNow": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.readCourseNow")({ lawsuit: randomUUID() })),
  },
  "tribunais.seeMovements": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.seeMovements")({ lawsuit: randomUUID() })),
  },
  "tribunais.decidePath": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.decidePath")({ path: randomUUID(), option: "aceitar" })),
  },
  "tribunais.sayJudgment": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.sayJudgment")({ publication: randomUUID(), is: false, result: null })),
  },
  "tribunais.saveCertificate": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveCertificate",
        )({ system: "projudi", kind: "a3_token", issuer: "", validUntil: "", checks: [] }),
      ),
  },
  "tribunais.askDjenHistory": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.askDjenHistory")({ lawsuit: randomUUID() })),
  },
  "tribunais.readPackageSheet": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readPackageSheet")(who, randomUUID())),
  },
  "tribunais.filingGuideOf": none("tribunais.filingGuideOf", SHEET, { files: "court", today: "2099-01-04" }),
  "tribunais.filingFilesOf": none("tribunais.filingFilesOf", SHEET),
  "tribunais.missingRows": none("tribunais.missingRows", []),
  "tribunais.lackOf": none("tribunais.lackOf", {
    id: "x",
    title: { key: "sheet.title" },
    hint: { key: "sheet.title" },
    groups: [],
  }),
  "tribunais.readTestCourt": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.readTestCourt")("um-token-que-nao-abre-nada-aqui")),
  },
  "tribunais.setFirmFilingWays": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.setFirmFilingWays")({ ways: ["hand"] })),
  },
  "tribunais.setMyFilingWay": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.setMyFilingWay")({ court: "TJGO", system: "projudi", way: "hand" })),
  },
  "tribunais.approveBatch": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.approveBatch")({ court: "TJGO", system: "projudi", packages: [randomUUID()] })),
  },
  "tribunais.stopBatch": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.stopBatch")({ batch: randomUUID() })),
  },
  "tribunais.testCourtReceive": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.testCourtReceive")("um-token-que-nao-abre-nada-aqui", randomUUID())),
  },
  "tribunais.testCourtStep": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "tribunais.testCourtStep")("um-token-que-nao-abre-nada-aqui", randomUUID(), "distribuicao")),
  },
  "tribunais.giveCourtLogin": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.giveCourtLogin",
        )({
          court: "TJGO",
          system: "projudi",
          login: "usuario.teste",
          password: "senha-de-teste",
        }),
      ),
  },
  "tribunais.giveMniCredential": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.giveMniCredential",
        )({ court: "TJGO", kind: "password", manifestante: "11222333000181", senha: "senha-de-teste" }),
      ),
  },
  "tribunais.readMniChannels": { kind: "loader", run: (d, who) => settle(fn(d, "tribunais.readMniChannels")(who)) },
  "tribunais.saveMachineChannel": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tribunais.saveMachineChannel",
        )({
          court: "TJGO",
          system: "projudi",
          endpoint: "",
          homologationEndpoint: "",
          version: "2.2.2",
          enabled: false,
          confirmed: false,
          fixedIp: false,
          codes: {},
          note: "",
        }),
      ),
  },
  "tribunais.endCourtLogin": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.endCourtLogin")({ connection: randomUUID() })),
  },
  "tribunais.readPackageFiles": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readPackageFiles")(who, randomUUID())),
  },
  "tribunais.declareLawyerCpf": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.declareLawyerCpf")({ cpf: "123.456.789-09" })),
  },
  "tribunais.startCloudSignature": {
    kind: "action",
    run: (d) => settle(fn(d, "tribunais.startCloudSignature")({ provider: "birdid" })),
  },
  "tribunais.finishCloudSignature": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "tribunais.finishCloudSignature")({ code: "codigo-qualquer", state: "estado-que-nao-existe" })),
  },
  "tribunais.readFirmCalendar": { kind: "loader", run: (d, who) => settle(fn(d, "tribunais.readFirmCalendar")(who)) },
  "tribunais.startGoogleCalendar": {
    kind: "action",
    run: (d) => withCalendar(() => settle(fn(d, "tribunais.startGoogleCalendar")())),
  },
  "tribunais.finishGoogleCalendar": {
    kind: "action",
    run: (d) =>
      withCalendar(() =>
        settle(fn(d, "tribunais.finishGoogleCalendar")({ code: "consentiu", state: "estado-que-nao-existe" })),
      ),
  },
  // The courts' console: a person of a firm is refused by admin inside the operator's one transaction, and the
  // operator's acts refuse anyone else.
  "tribunais.readCourtsConsole": { kind: "loader", run: (d, who) => settle(fn(d, "tribunais.readCourtsConsole")(who)) },
  "tribunais.readCalendarDays": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "tribunais.readCalendarDays")(who, "TJGO", 2099)),
  },
  "tribunais.saveCalendarDay": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "tribunais.saveCalendarDay",
      )({ court: "TJGO", day: "2099-03-24", kind: "closed", label: "Dia de teste" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.removeCalendarDay": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "tribunais.removeCalendarDay")({ id: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.checkCalendarYear": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "tribunais.checkCalendarYear",
      )({ court: "TJGO", year: 2099, sourceUrl: "https://www.tjgo.jus.br/", note: "" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.saveScreenSystem": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "tribunais.saveScreenSystem",
      )({
        key: "projudi-tjgo",
        ways: ["extension"],
        ruleNote: "Uma regra lida",
        ruleReadOn: "2099-03-24",
        asksContact: false,
      });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.askXray": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "tribunais.askXray")({ uf: "GO", number: "12345", days: 7 });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.readXray": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "tribunais.readXray")({ id: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.retireScreenMap": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "tribunais.retireScreenMap")({ map: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "tribunais.tribunaisWords": none("tribunais.tribunaisWords", "publications.title"),
  "tribunais.tribunaisHas": none("tribunais.tribunaisHas", "category.prazo"),
  "tribunais.tribunaisRefusal": none("tribunais.tribunaisRefusal", "not_allowed"),
  "tribunais.courtDay": none("tribunais.courtDay", "2099-03-24"),
  "tribunais.courtWeekday": none("tribunais.courtWeekday", "2099-03-24"),
  "tribunais.daysBetween": none("tribunais.daysBetween", "2099-03-01", "2099-03-24"),
  "trabalho.trabalhoWords": none("trabalho.trabalhoWords", "work.title"),
  "trabalho.trabalhoHas": none("trabalho.trabalhoHas", "work.kind.msg.replied"),
  "trabalho.trabalhoRefusal": none("trabalho.trabalhoRefusal", "not_allowed"),
  "trabalho.familyRows": none("trabalho.familyRows", {
    months: ["2099-01-01"],
    decides: false,
    cost_cents: null,
    kinds: [],
  }),
  "trabalho.workTotals": none("trabalho.workTotals", {
    months: ["2099-01-01"],
    decides: false,
    cost_cents: null,
    kinds: [],
  }),
  "trabalho.workSheet": none(
    "trabalho.workSheet",
    { months: ["2099-01-01"], decides: false, cost_cents: null, kinds: [] },
    (kind: string) => kind,
    ["Tipo", "Min"],
  ),
  "trabalho.hoursSaid": none("trabalho.hoursSaid", 90),
  "trabalho.brasiliaDayStart": none("trabalho.brasiliaDayStart", new Date(0)),
  "trabalho.durationSaid": none("trabalho.durationSaid", 600),
  "trabalho.greetingOf": none("trabalho.greetingOf", new Date(0)),
  "trabalho.moveOf": none("trabalho.moveOf", 2, 1),
  "trabalho.periodOf": none("trabalho.periodOf", "hoje", new Date(0)),
  "trabalho.minutesOf": none("trabalho.minutesOf", { default_minutes: 3, firm_minutes: null }),
  "trabalho.readWorkPage": { kind: "loader", run: (d, who) => settle(fn(d, "trabalho.readWorkPage")(who)) },
  "trabalho.readHomeWeek": { kind: "loader", run: (d, who) => settle(fn(d, "trabalho.readHomeWeek")(who)) },
  "trabalho.readNightSummary": { kind: "loader", run: (d, who) => settle(fn(d, "trabalho.readNightSummary")(who)) },
  "trabalho.askNightSummary": { kind: "action", run: (d) => settle(fn(d, "trabalho.askNightSummary")({})) },
  "trabalho.readHomeCases": { kind: "loader", run: (d, who) => settle(fn(d, "trabalho.readHomeCases")(who)) },
  "trabalho.readHomeNumbers": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "trabalho.readHomeNumbers")(who, new Date(0), new Date())),
  },
  "trabalho.readWorkTimeline": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "trabalho.readWorkTimeline")(who, new Date(0))),
  },
  "trabalho.saveWorkEstimates": {
    kind: "action",
    run: (d) => settle(fn(d, "trabalho.saveWorkEstimates")({ minutes: {}, setCost: false, costCents: null })),
  },
  // The whole portfolio (F9; TR-057, TB-060): the beginning is one command, each page one read under the session.
  "trabalho.beginPortfolio": { kind: "action", run: (d) => settle(fn(d, "trabalho.beginPortfolio")({})) },
  "trabalho.readPortfolioPage": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "trabalho.readPortfolioPage")(who, "1", "clientes", 0)),
  },
  "trabalho.isPortfolioSheet": none("trabalho.isPortfolioSheet", "clientes"),
  "trabalho.portfolioRefusalOf": none("trabalho.portfolioRefusalOf", "daily_limit"),
  "trabalho.portfolioWords": none("trabalho.portfolioWords"),
  // The tasks and the POPs (F11, part tarefas).
  "tarefas.readTaskBoard": { kind: "loader", run: (d, who) => fn(d, "tarefas.readTaskBoard")(who, "all", null) },
  "tarefas.readTaskLoad": { kind: "loader", run: (d, who) => fn(d, "tarefas.readTaskLoad")(who) },
  "tarefas.readTasksDone": { kind: "loader", run: (d, who) => fn(d, "tarefas.readTasksDone")(who, 0) },
  "tarefas.readTaskDetail": { kind: "loader", run: (d, who) => fn(d, "tarefas.readTaskDetail")(who, randomUUID()) },
  "tarefas.readPopsPage": { kind: "loader", run: (d, who) => fn(d, "tarefas.readPopsPage")(who) },
  "tarefas.readPopProposals": {
    kind: "loader",
    run: (d, who) => fn(d, "tarefas.readPopProposals")(who, [randomUUID()]),
  },
  "tarefas.readCaseTasks": { kind: "loader", run: (d, who) => fn(d, "tarefas.readCaseTasks")(who, randomUUID()) },
  "tarefas.readConversationTasks": {
    kind: "loader",
    run: (d, who) => fn(d, "tarefas.readConversationTasks")(who, randomUUID()),
  },
  "tarefas.readTodayTasks": { kind: "loader", run: (d, who) => fn(d, "tarefas.readTodayTasks")(who) },
  "tarefas.readTaskProposal": { kind: "loader", run: (d, who) => fn(d, "tarefas.readTaskProposal")(who, randomUUID()) },
  "tarefas.saveTask": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.saveTask")({ task: null, fields: { title: "Ligar para a cliente" } })),
  },
  "tarefas.moveTask": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.moveTask")({ task: randomUUID(), column: randomUUID(), before: null })),
  },
  "tarefas.markTaskDone": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.markTaskDone")({ task: randomUUID(), done: true })),
  },
  "tarefas.deleteTask": { kind: "action", run: (d) => settle(fn(d, "tarefas.deleteTask")({ task: randomUUID() })) },
  "tarefas.saveChecklistItem": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "tarefas.saveChecklistItem")({ task: randomUUID(), item: null, text: "Item", done: null, remove: false }),
      ),
  },
  "tarefas.addTaskComment": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.addTaskComment")({ task: randomUUID(), body: "Feito", mentions: [] })),
  },
  "tarefas.saveTaskColumns": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tarefas.saveTaskColumns",
        )({
          columns: [
            { id: null, name: "A fazer", stage: "todo" },
            { id: null, name: "Feito", stage: "done" },
          ],
        }),
      ),
  },
  "tarefas.savePop": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "tarefas.savePop",
        )({
          pop: null,
          name: "Boas-vindas",
          trigger: "manual",
          acts: [],
          steps: [{ title: "Ligar para o cliente", offset: "D+1u", who: "applier", checklist: [] }],
          reading: null,
        }),
      ),
  },
  "tarefas.archivePop": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.archivePop")({ pop: randomUUID(), reason: "Não usamos mais" })),
  },
  "tarefas.applyPop": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.applyPop")({ pop: randomUUID(), case: null, deadline: null })),
  },
  "tarefas.declinePop": { kind: "action", run: (d) => settle(fn(d, "tarefas.declinePop")({ deadline: randomUUID() })) },
  "tarefas.requestPopReading": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.requestPopReading")({ file: randomUUID() })),
  },
  "tarefas.forgetPopFile": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.forgetPopFile")({ file: randomUUID() })),
  },
  "tarefas.setCaseResponsible": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.setCaseResponsible")({ case: randomUUID(), person: null })),
  },
  "tarefas.proposeTask": {
    kind: "action",
    run: (d) => settle(fn(d, "tarefas.proposeTask")({ conversation: randomUUID() })),
  },
  "tarefas.boardAddressOf": none("tarefas.boardAddressOf", { ver: "mine", tarefa: "nada" }),
  "tarefas.boardHref": none(
    "tarefas.boardHref",
    { view: "all", person: null, load: false, done: null, task: null },
    { view: "late" },
  ),
  "tarefas.dueState": none("tarefas.dueState", { due_on: "2099-03-02", done_at: null }, "2099-03-03"),
  "tarefas.isTaskId": none("tarefas.isTaskId", "nada"),
  "tarefas.taskShortDay": none("tarefas.taskShortDay", "2099-03-02"),
  "tarefas.proposedSteps": none("tarefas.proposedSteps", {
    deadline_id: "d",
    case_id: "c",
    starts_on: "2099-03-02",
    ends_on: "2099-03-20",
    today: "2099-03-01",
    pop: { id: "p", name: "Réplica", steps: [{ title: "Ler", offset: "D+1u", who: "responsible", checklist: [] }] },
    owners: [{ owner: null, by_one: false, one_work: null, name: null }],
    place: { proceedingKind: null, system: null, comarca: null },
    calendar: { years: [], days: [] },
  }),
  "tarefas.tarefasWords": none("tarefas.tarefasWords", "page.title"),
  "tarefas.tarefasHas": none("tarefas.tarefasHas", "page.title"),
  "tarefas.tarefasRefusal": none("tarefas.tarefasRefusal", "not_allowed"),
  "tarefas.tarefasTemplate": none("tarefas.tarefasTemplate", "card.case"),
  "tarefas.tarefasIslandWords": none("tarefas.tarefasIslandWords", ["panel."]),
  // The Funil (F12; MK-001 to MK-013): the board and the month's funnel in one transaction, a card, the contact's lines,
  // and each command one.
  "marketing.readFunnelBoard": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "marketing.readFunnelBoard")(who, null, null)),
  },
  "marketing.readFunnelCard": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "marketing.readFunnelCard")(who, randomUUID())),
  },
  "marketing.readConversationFunnel": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "marketing.readConversationFunnel")(who, randomUUID())),
  },
  "marketing.moveFunnelCard": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.moveFunnelCard")({ card: randomUUID(), stage: randomUUID() })),
  },
  "marketing.loseFunnelCard": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.loseFunnelCard")({ card: randomUUID(), reason: "Achou caro", reasonId: null })),
  },
  "marketing.undoFunnelMove": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.undoFunnelMove")({ card: randomUUID() })),
  },
  "marketing.answerFunnelSuggestion": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.answerFunnelSuggestion")({ card: randomUUID(), accept: true })),
  },
  "marketing.setFunnelValue": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.setFunnelValue")({ card: randomUUID(), cents: 150_000 })),
  },
  "marketing.saveFunnelStages": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "marketing.saveFunnelStages",
        )({
          area: randomUUID(),
          stages: [{ id: null, name: "Reunião marcada", rule: "A pessoa marcou dia e hora com um advogado." }],
          moves: {},
          reasons: null,
        }),
      ),
  },
  // The Remarketing (F12; MK-014 to MK-020): the page's read one transaction, each command one.
  "marketing.readRemarketing": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "marketing.readRemarketing")(who, null, null)),
  },
  "marketing.saveRemarketingRule": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "marketing.saveRemarketingRule",
        )({ stage: randomUUID(), enabled: true, steps: [180, 1200], loseAfter: 4320, loseReason: "Sem resposta" }),
      ),
  },
  "marketing.stopRemarketing": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.stopRemarketing")({ card: randomUUID() })),
  },
  "marketing.restartRemarketing": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.restartRemarketing")({ card: randomUUID() })),
  },
  "marketing.undoRemarketingLoss": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.undoRemarketingLoss")({ card: randomUUID() })),
  },
  "marketing.remarketingLine": none(
    "marketing.remarketingLine",
    {
      state: "waiting",
      step: 1,
      total: 2,
      next_at: "2099-01-15T11:00:00Z",
      lose_at: null,
      reason: null,
      undoable: false,
    },
    new Date("2099-01-15T09:00:00Z"),
  ),
  "marketing.remarketingLineWords": none("marketing.remarketingLineWords", { key: "line.kept" }, (key: string) => key),
  "marketing.ruleOfStage": none(
    "marketing.ruleOfStage",
    { id: "x", key: null, name: "Interessado", proposed: false, saved: null, by: null, at: null, live: 0 },
    null,
  ),
  "marketing.amountWords": none("marketing.amountWords", 180, (key: string) => key),
  "marketing.stepsWords": none("marketing.stepsWords", [180, 1200], (key: string) => key),
  "marketing.remarketingAddressOf": none("marketing.remarketingAddressOf", { mes: "2099-01" }),
  "marketing.remarketingHref": none(
    "marketing.remarketingHref",
    { area: null, month: null, stage: null },
    { month: "2099-01" },
  ),
  "marketing.funnelAddressOf": none("marketing.funnelAddressOf", { mes: "2099-01" }),
  "marketing.funnelHref": none(
    "marketing.funnelHref",
    { area: null, month: null, card: null, stages: false },
    { month: "2099-01" },
  ),
  "marketing.monthName": none("marketing.monthName", "2099-01"),
  "marketing.reais": none("marketing.reais", 150_000),
  "marketing.recentMonths": none("marketing.recentMonths", "2099-01-15", 3),
  "marketing.marketingWords": none("marketing.marketingWords", "page.title"),
  "marketing.marketingHas": none("marketing.marketingHas", "page.title"),
  "marketing.marketingRefusal": none("marketing.marketingRefusal", "not_allowed"),
  "marketing.marketingTemplate": none("marketing.marketingTemplate", "card.case"),
  "marketing.marketingIslandWords": none("marketing.marketingIslandWords", ["panel."]),
  // The Segments (F12; MK-029 to MK-031): the page's read one transaction, the live count one, each command one, the
  // spreadsheet one.
  "marketing.readSegments": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readSegments")(who)) },
  "marketing.countSegment": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "marketing.countSegment")(who, { ufs: ["GO"] })),
  },
  "marketing.saveSegment": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "marketing.saveSegment")({ segment: null, name: "Clientes de Goiás", filters: { ufs: ["GO"] } })),
  },
  "marketing.archiveSegment": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.archiveSegment")({ segment: randomUUID(), reason: "Campanha encerrada" })),
  },
  "marketing.restoreSegment": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.restoreSegment")({ segment: randomUUID() })),
  },
  "marketing.acceptMarketingTerm": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.acceptMarketingTerm")({ term: randomUUID() })),
  },
  "marketing.exportSegment": {
    kind: "action",
    run: (d, who) => settle(fn(d, "marketing.exportSegment")(who, { segment: randomUUID(), columns: ["nome"] })),
  },
  "marketing.chosenColumns": none("marketing.chosenColumns", ["nome", "email"]),
  "marketing.filtersCount": none("marketing.filtersCount", { ufs: ["GO"], age_min: 30 }),
  "marketing.filtersOf": none("marketing.filtersOf", { ufs: ["GO"] }),
  "marketing.segmentCells": none("marketing.segmentCells", ["nome"], [{ nome: "Ana" }], (key: string) => key),
  "marketing.segmentFileName": none("marketing.segmentFileName", "Clientes de Goiás", "2099-01-15"),
  "marketing.segmentsAddressOf": none("marketing.segmentsAddressOf", { segmento: "novo" }),
  "marketing.segmentsHref": none(
    "marketing.segmentsHref",
    { segment: null, export: null, term: false, area: null, month: null },
    { term: true },
  ),
  // Resultados por canal (F12; MK-036 to MK-038): the page's read one transaction, a page of bills' channels one, each
  // command one.
  "marketing.readResults": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readResults")(who, 3, null)) },
  "marketing.readBillChannels": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "marketing.readBillChannels")(who, [randomUUID()])),
  },
  "marketing.setCostChannel": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.setCostChannel")({ kind: "bill", id: randomUUID(), channel: "ads" })),
  },
  "marketing.confirmCostChannels": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.confirmCostChannels")({ rows: [randomUUID()] })),
  },
  "marketing.channelCost": none(
    "marketing.channelCost",
    { key: "ads", leads: 2, leadsWon: 1, cases: 1, receivedCents: 0, openCents: 0, costCents: 500 },
    false,
    String,
  ),
  "marketing.channelCaseKeys": none("marketing.channelCaseKeys", "referral", false),
  "marketing.channelNameKey": none("marketing.channelNameKey", "ads"),
  "marketing.channelReach": none("marketing.channelReach", {
    key: "ads",
    leads: 2,
    leadsWon: 1,
    cases: 1,
    receivedCents: 0,
    openCents: 0,
    costCents: null,
  }),
  "marketing.compared": none("marketing.compared", 120, 100),
  "marketing.costPerCase": none("marketing.costPerCase", 1000, 3),
  "marketing.costsToPay": none("marketing.costsToPay", {
    period: { first: "2099-01-01", last: "2099-01-01", months: 1, before: "2098-12-01" },
    waiting: [],
    done: [],
  }),
  "marketing.resultsEmpty": none("marketing.resultsEmpty", {
    period: { first: "2099-01-01", last: "2099-01-01" },
    channels: [],
    totals: { receivedCents: 0, openCents: 0, cases: 0, leads: 0 },
    costs: { totalCents: 0, waitingCents: 0 },
    waiting: [],
    done: [],
    waitingCount: 0,
  }),
  // The Radar geral (F12; MK-067): the page's read is one transaction; the rest is pure.
  "marketing.readRadar": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readRadar")(who)) },
  "marketing.radarDay": none("marketing.radarDay", "2099-01-02"),
  "marketing.radarUfOf": none("marketing.radarUfOf", "go"),
  "marketing.radarView": none(
    "marketing.radarView",
    { countedOn: "2099-01-02", year: 2099, states: [{ uf: "GO", lawyers: 10, population: 1000 }] },
    "GO",
  ),
  "marketing.deltaText": none("marketing.deltaText", { move: "up", difference: 20, percent: 20 }, String),
  "marketing.feeBar": none("marketing.feeBar", { key: "ads", receivedCents: 100, openCents: 0 }, []),
  "marketing.isHoped": none("marketing.isHoped", { move: "up", difference: 1, percent: null }, "up"),
  "marketing.resultsAddressOf": none("marketing.resultsAddressOf", { periodo: "3" }),
  "marketing.resultsDays": none("marketing.resultsDays", { first: "2099-01-01", last: "2099-03-01" }),
  "marketing.resultsHref": none("marketing.resultsHref", { span: 1, area: null, costs: false }, { costs: true }),
  "marketing.takesCost": none("marketing.takesCost", "ads"),
  "marketing.billChannelLine": none("marketing.billChannelLine", {
    bill: "b",
    proposed: "ads",
    proposed_by: "vendor",
    reason: "Meta",
    failed: false,
    channel: null,
    who: null,
    at: null,
  }),
  "marketing.billCost": none(
    "marketing.billCost",
    { proposed: null, proposed_by: null, reason: null, failed: false, channel: "ads", who: "Ana", at: null },
    {
      id: "b",
      counterparty: "Meta",
      description: null,
      cents: "100",
      due_on: "2099-01-10",
      paid_on: null,
      status: "paid",
    },
  ),
  "marketing.costChannelNames": none("marketing.costChannelNames"),
  "marketing.costChoice": none("marketing.costChoice", {
    row: null,
    kind: "entry",
    id: "e",
    payee: "Gráfica Exemplo",
    description: null,
    cents: 1000,
    day: "2099-01-10",
    paidOn: null,
    status: "paid",
    proposed: null,
    proposedBy: null,
    reason: null,
    failed: false,
    channel: null,
    who: null,
    at: null,
  }),
  "marketing.costChoiceWords": none("marketing.costChoiceWords"),
  "marketing.costDay": none("marketing.costDay", "2099-01-10"),
  // The Conteúdo (F12; MK-039 to MK-047): the page's read one transaction, each command one.
  "marketing.readContent": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readContent")(who, null)) },
  "marketing.readContentWeek": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readContentWeek")(who)) },
  "marketing.saveContentSettings": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "marketing.saveContentSettings",
        )({
          instagram: "@escritorio.exemplo",
          linkedin: null,
          youtube: null,
          perWeek: 3,
          approvers: "any_lawyer",
          approverIds: [],
          areaIds: null,
        }),
      ),
  },
  "marketing.declineContent": { kind: "action", run: (d) => settle(fn(d, "marketing.declineContent")({})) },
  "marketing.dropContentPiece": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.dropContentPiece")({ piece: randomUUID() })),
  },
  "marketing.askContentArt": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.askContentArt")({ piece: randomUUID() })),
  },
  "marketing.saveArtTheme": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.saveArtTheme")({ theme: "escuro", piece: null })),
  },
  "marketing.requestContentPiece": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "marketing.requestContentPiece",
        )({
          request: "Um carrossel sobre o prazo de reclamar da bagagem extraviada",
          format: "carrossel",
          network: "instagram",
          area: null,
          day: "2099-03-05",
        }),
      ),
  },
  "marketing.changeContentPiece": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.changeContentPiece")({ piece: randomUUID(), note: "Troque a chamada final" })),
  },
  "marketing.approveContentPiece": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "marketing.approveContentPiece")({ piece: randomUUID(), hash: "0123456789abcdef0123456789abcdef" })),
  },
  "marketing.publishContentPiece": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "marketing.publishContentPiece")({ piece: randomUUID(), link: "https://www.instagram.com/p/exemplo" }),
      ),
  },
  "marketing.brasiliaDay": none("marketing.brasiliaDay", new Date("2099-03-02T12:00:00Z")),
  "marketing.cardDay": none("marketing.cardDay", "2099-03-05", "2099-03-02", (key: string) => key),
  "marketing.sentenceDay": none("marketing.sentenceDay", "2099-03-05", "2099-03-02", (key: string) => key),
  "marketing.contentAddressOf": none("marketing.contentAddressOf", { ajustes: "1" }),
  "marketing.contentHref": none(
    "marketing.contentHref",
    { area: null, piece: null, settings: false, request: false },
    { settings: true },
  ),
  "marketing.requestDay": none("marketing.requestDay", "2099-03-02", ["2099-03-04"], 3),
  "marketing.contentDidLines": none("marketing.contentDidLines", {
    conversations: 3,
    areas: 1,
    topics: 2,
    written: 1,
    shortened: 0,
    checked: 1,
    swapped: 0,
  }),
  "marketing.didWords": none("marketing.didWords", { key: "did.written", values: { pautas: 2 } }, (key: string) => key),
  "marketing.countedValues": none("marketing.countedValues", { pautas: 1 }, (key: string) => key),
  "marketing.contentWaits": none("marketing.contentWaits", []),
  "marketing.pieceArtToDraw": none("marketing.pieceArtToDraw", {
    art: null,
    art_state: null,
    work: null,
    status: "em_fila",
  }),
  "marketing.slideWords": none("marketing.slideWords", { role: "gancho", label: "DIVÓRCIO", title: "Sem briga" }),
  "marketing.pieceStanding": none(
    "marketing.pieceStanding",
    { status: "ideia", work: null, written_at: null, work_failed: false },
    "2099-03-02",
  ),
  "marketing.standingWords": none(
    "marketing.standingWords",
    { key: "standing.idea", values: {}, turn: "onejur" },
    "2099-03-02",
    (key: string) => key,
  ),
  "marketing.piecePanelView": none(
    "marketing.piecePanelView",
    {
      id: "p",
      status: "ideia",
      origin: "roteiro",
      title: "Pensão atrasada",
      area_id: null,
      area_name: "Família",
      asked: 0,
      asked_from: null,
      asked_to: null,
      examples: null,
      network: null,
      format: null,
      ratio: null,
      planned_on: null,
      hook: null,
      hook_type: null,
      caption: null,
      slides: null,
      written_at: null,
      work: null,
      work_failed: false,
      change_note: null,
      check: null,
      art_state: null,
      art_rounds: 0,
      art: null,
      approved_art_version: null,
      approved_by_name: null,
      approved_oab: null,
      approved_at: null,
      published_link: null,
      published_at: null,
      hash: "h",
      updated_at: "2099-03-01T09:00:00Z",
    },
    {
      settings: null,
      may: { settings: false, approve: false, act: true },
      area: null,
      areas: [],
      lawyers: [],
      pieces: [],
      did: { conversations: 0, areas: 0, topics: 0, written: 0, shortened: 0, drawn: 0, checked: 0, swapped: 0 },
      brand: { color: null, theme: null, logo_file_id: null, firm_name: null, may_theme: false },
      reading: null,
    },
    "2099-03-02",
    (key: string) => key,
  ),
  // The Site (F12; MK-055 to MK-064): the page's read, the preview's and a lawyer's card one transaction each, the
  // edge's question one as the server, each command one.
  "marketing.readSiteBoard": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readSiteBoard")(who)) },
  "marketing.readSitePreview": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readSitePreview")(who)) },
  "marketing.readSiteMember": { kind: "loader", run: (d, who) => settle(fn(d, "marketing.readSiteMember")(who)) },
  "marketing.siteHostAllowed": {
    kind: "loader",
    run: (d) => settle(fn(d, "marketing.siteHostAllowed")("www.prado-exemplo.test")),
  },
  "marketing.startSite": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "marketing.startSite")({ note: "Primeira conversa no escritório.", currentUrl: null, currentFrom: null }),
      ),
  },
  "marketing.saveSitePageHead": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "marketing.saveSitePageHead")({ page: randomUUID(), title: "Início", description: "O escritório." }),
      ),
  },
  "marketing.setSitePageHidden": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.setSitePageHidden")({ page: randomUUID(), hidden: true })),
  },
  "marketing.askSitePageRewrite": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "marketing.askSitePageRewrite")({ page: randomUUID(), block: "b1", request: "Mais curto." })),
  },
  "marketing.publishSite": { kind: "action", run: (d) => settle(fn(d, "marketing.publishSite")({})) },
  "marketing.takeDownSite": { kind: "action", run: (d) => settle(fn(d, "marketing.takeDownSite")({})) },
  "marketing.saveSiteMember": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "marketing.saveSiteMember",
        )({
          appear: true,
          title: "Sócia",
          showPhoto: false,
          areaIds: [],
          text: "Autorizo o escritório a mostrar no site dele o meu nome e a minha função (Sócia).",
        }),
      ),
  },
  "marketing.askSiteArticle": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "marketing.askSiteArticle")({ area: randomUUID(), topic: "prazo-do-processo", author: randomUUID() }),
      ),
  },
  "marketing.dismissSiteTopic": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.dismissSiteTopic")({ area: randomUUID(), topic: "prazo-do-processo" })),
  },
  "marketing.decideSiteArticle": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "marketing.decideSiteArticle",
        )({
          article: randomUUID(),
          approve: true,
          hash: "0123456789abcdef0123456789abcdef",
          note: null,
        }),
      ),
  },
  "marketing.withdrawSiteArticle": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.withdrawSiteArticle")({ article: randomUUID() })),
  },
  "marketing.setSiteArticleAuthor": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.setSiteArticleAuthor")({ article: randomUUID(), author: randomUUID() })),
  },
  "marketing.setSiteDomain": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.setSiteDomain")({ host: "www.prado-exemplo.test" })),
  },
  "marketing.removeSiteDomain": { kind: "action", run: (d) => settle(fn(d, "marketing.removeSiteDomain")({})) },
  "marketing.askSiteDiagnosis": {
    kind: "action",
    run: (d) => settle(fn(d, "marketing.askSiteDiagnosis")({ url: "https://www.prado-exemplo.test" })),
  },
  "marketing.articleStanding": none("marketing.articleStanding", { state: "writing", author_id: "x" }, "x"),
  "marketing.changesWaiting": none("marketing.changesWaiting", { site: null }),
  "marketing.diagnosisMeasures": none("marketing.diagnosisMeasures", { speed: [], accessibility: [], crawlers: [] }),
  "marketing.measureText": none("marketing.measureText", { key: "lcp", value: 2500, verdict: "good" }),
  "marketing.insidePreview": none("marketing.insidePreview", '<a href="/x">x</a>', "/p"),
  "marketing.latestDiagnosis": none("marketing.latestDiagnosis", { diagnoses: [] }, "current"),
  "marketing.pageStanding": none("marketing.pageStanding", { hidden: true }),
  "marketing.previewHref": none("marketing.previewHref", "/"),
  "marketing.proposedSite": none("marketing.proposedSite", { proposal: { profile: null, email_domains: [] } }),
  "marketing.publishBlocker": none("marketing.publishBlocker", { platform_host: null, pages: [] }),
  "marketing.publishing": none("marketing.publishing", { site: null }),
  "marketing.shownPages": none("marketing.shownPages", { pages: [] }),
  "marketing.siteAddress": none("marketing.siteAddress", { domain: null, site: null, platform_host: null }),
  "marketing.siteAddressOf": none("marketing.siteAddressOf", { pagina: "inicio" }),
  "marketing.siteEarly": none("marketing.siteEarly", { site: null }),
  "marketing.siteHref": none("marketing.siteHref", { page: "inicio" }),
  "marketing.siteLabel": none("marketing.siteLabel", { site: null, platform_host: null }),
  "marketing.siteLive": none("marketing.siteLive", { site: null }),
  "marketing.siteStage": none("marketing.siteStage", { site: null }),
  "marketing.siteWaits": none("marketing.siteWaits", {
    site: null,
    may: { publish: false, sign: false },
    me: "x",
    members: [],
    articles: [],
    pages: [],
    domain: null,
    platform_host: null,
  }),
  "marketing.writtenPages": none("marketing.writtenPages", { pages: [] }),
  "marketing.readSiteFacts": none("marketing.readSiteFacts", null, () => null),
  "marketing.siteInput": none(
    "marketing.siteInput",
    {
      firm: { name: "Prado Advocacia" },
      brand: { colour: "#1f5f4a", logoPath: null, logoSize: null },
      whatsapp: { number: null, attendant: null },
      areas: [],
      team: [],
      vacancies: [],
      articles: [],
    },
    [],
  ),
  "marketing.siteEntryName": none("marketing.siteEntryName", "www.prado-exemplo.test"),
  // The books' base (F10; FI-001 to FI-011, FI-077): each read one transaction, each command one.
  "financeiro.readBooksHome": { kind: "loader", run: (d, who) => settle(fn(d, "financeiro.readBooksHome")(who)) },
  "financeiro.readBooksSettings": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readBooksSettings")(who)),
  },
  "financeiro.readBooksRegisters": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readBooksRegisters")(who)),
  },
  "financeiro.readEntries": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readEntries")(who, { view: "todos", query: null, page: 1, size: 100 })),
  },
  "financeiro.openBooks": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.openBooks")({ firstDay: "2099-01-01" })),
  },
  "financeiro.setBooksAccess": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.setBooksAccess")({ user: randomUUID(), level: "view" })),
  },
  "financeiro.saveCategory": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "financeiro.saveCategory")({ id: null, kind: "expense", name: "Cursos", dre: null, dfc: null })),
  },
  "financeiro.saveCostCenter": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.saveCostCenter")({ id: null, name: "Geral" })),
  },
  "financeiro.saveAccount": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.saveAccount")({ id: null, fields: { kind: "cash", name: "Caixa" } })),
  },
  "financeiro.archiveRegister": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "financeiro.archiveRegister")({ what: "category", id: randomUUID(), reason: "Não usamos" })),
  },
  "financeiro.saveEntry": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.saveEntry",
        )({
          kind: "income",
          account_id: randomUUID(),
          cents: 100,
          occurred_on: "2099-01-01",
        }),
      ),
  },
  "financeiro.cancelEntry": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.cancelEntry")({ id: randomUUID(), reason: "Foi engano" })),
  },
  "financeiro.setMoneyApart": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.setMoneyApart")({ id: randomUUID(), apart: true })),
  },
  // The books' reports, the closing, the accountant and the edges (F10; FI-012, FI-067 to FI-075, FI-079, FI-082):
  // each read one transaction, each command one; the file of the entries one command the route writes from.
  "financeiro.readReportsPage": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readReportsPage")(who, "2099-01-01")),
  },
  "financeiro.readMonthPackage": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readMonthPackage")(who, "2099-01-01")),
  },
  "financeiro.readAccountant": { kind: "loader", run: (d, who) => settle(fn(d, "financeiro.readAccountant")(who)) },
  "financeiro.readOverdueValues": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readOverdueValues")(who)),
  },
  "financeiro.closeMonth": { kind: "action", run: (d) => settle(fn(d, "financeiro.closeMonth")({ month: "2099-01" })) },
  "financeiro.reopenMonth": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.reopenMonth")({ month: "2099-01", reason: "Faltou uma nota" })),
  },
  "financeiro.saveBudget": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.saveBudget")({ month: "2099-01", months: 1, rows: [] })),
  },
  "financeiro.recordInvoice": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "financeiro.recordInvoice")({ entry: randomUUID(), number: "123", issuedOn: "2099-01-02", cents: null }),
      ),
  },
  "financeiro.readInvoice": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.readInvoice")({ entry: randomUUID(), file: randomUUID() })),
  },
  "financeiro.saveAccountant": {
    kind: "action",
    run: (d) =>
      settle(fn(d, "financeiro.saveAccountant")({ name: "Contadora Teste", email: "contadora@exemplo.test" })),
  },
  "financeiro.removeAccountant": { kind: "action", run: (d) => settle(fn(d, "financeiro.removeAccountant")({})) },
  "financeiro.sendPackage": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.sendPackage")({ month: "2099-01" })),
  },
  "financeiro.exportEntries": {
    kind: "action",
    run: (d, who) => settle(fn(d, "financeiro.exportEntries")(who, { view: "todos", query: null, format: "xlsx" })),
  },
  "financeiro.brDay": none("financeiro.brDay", "2099-01-02"),
  "financeiro.budgetStanding": none("financeiro.budgetStanding", {
    categoryId: "c",
    category: "Aluguel",
    kind: "expense",
    planned: 100,
    actual: 120,
  }),
  "financeiro.changeOf": none("financeiro.changeOf", 120, 100),
  "financeiro.entriesSheet": none("financeiro.entriesSheet", [], {
    title: "Lançamentos",
    managerial: "",
    countLine: "",
    columns: {},
    kinds: {},
    byOne: "",
    byPerson: "",
    inForce: "",
    cancelled: "",
  }),
  "financeiro.entriesTable": none("financeiro.entriesTable", [], {
    title: "Lançamentos",
    managerial: "",
    countLine: "",
    columns: {},
    kinds: {},
    byOne: "",
    byPerson: "",
    inForce: "",
    cancelled: "",
  }),
  "financeiro.flowOwn": none("financeiro.flowOwn", { dfc: [] }),
  "financeiro.flowTotal": none("financeiro.flowTotal", { dfc: [] }, "operacional"),
  "financeiro.lineTotal": none("financeiro.lineTotal", { dre: [] }, "receita"),
  "financeiro.monthOfAddress": none("financeiro.monthOfAddress", "2099-01", "2099-03-01", null),
  "financeiro.monthStep": none("financeiro.monthStep", "2099-01-01", -1),
  "financeiro.result": none("financeiro.result", { dre: [], losses: 0 }),
  "financeiro.clientOverdueWords": none("financeiro.clientOverdueWords", "02/01/2099"),
  "financeiro.exportIslandWords": none("financeiro.exportIslandWords"),
  "financeiro.exportWords": none("financeiro.exportWords"),
  "financeiro.monthSaid": none("financeiro.monthSaid", "2099-01-01"),
  "financeiro.packageWords": none("financeiro.packageWords"),
  "financeiro.isGreen": none("financeiro.isGreen", { lines: 0, accounts: 0, apart: 0 }),
  "financeiro.personMayClose": none("financeiro.personMayClose", {
    month: "2099-01-01",
    today: "2099-02-03",
    openedOn: "2099-01-01",
    closed: false,
    check: { lines: 0, accounts: 0, apart: 0 },
  }),
  // The statement and its conciliation (F10; FI-014 to FI-022): each read one transaction, each command one.
  "financeiro.readConciliation": {
    kind: "loader",
    run: (d, who) =>
      settle(fn(d, "financeiro.readConciliation")(who, { view: "esperam", account: null, page: 1, size: 50 })),
  },
  "financeiro.readLineCandidates": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "financeiro.readLineCandidates")(who, randomUUID())),
  },
  "financeiro.beginStatement": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.beginStatement",
        )({
          account: randomUUID(),
          fileName: "extrato.ofx",
          sha256: "0".repeat(64),
          format: "ofx",
        }),
      ),
  },
  "financeiro.addStatementLines": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "financeiro.addStatementLines",
        )({
          statement: randomUUID(),
          lines: [
            {
              posted_on: "2099-01-01",
              cents: -100,
              memo: "TARIFA",
              bank_id: null,
              base: "2099-01-01|-100|tarifa",
              key: "2099-01-01|-100|tarifa|#1",
            },
          ],
        }),
      ),
  },
  "financeiro.finishStatement": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.finishStatement")({ statement: randomUUID() })),
  },
  "financeiro.removeStatement": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.removeStatement")({ statement: randomUUID(), reason: "Foi engano" })),
  },
  "financeiro.decideLine": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.decideLine")({ line: randomUUID(), as: "nothing" })),
  },
  "financeiro.undoLine": {
    kind: "action",
    run: (d) => settle(fn(d, "financeiro.undoLine")({ line: randomUUID() })),
  },
  "financeiro.ruleWords": none("financeiro.ruleWords", "conciliacao-v1:bill"),
  "financeiro.lineState": none("financeiro.lineState", {
    state: "pending",
    working: false,
    repeated: true,
    undone: false,
    decided_by_one: false,
  }),
  "financeiro.statementState": none("financeiro.statementState", {
    status: "done",
    pdf_state: null,
    lines_working: 0,
    lines_waiting: 1,
    lines_by_one: 2,
    balance_gap_cents: "0",
  }),
  "financeiro.centsOf": none("financeiro.centsOf", "1.234,56"),
  "financeiro.money": none("financeiro.money", 123456),
  "financeiro.readsBooks": none("financeiro.readsBooks", "view"),
  "financeiro.operatesBooks": none("financeiro.operatesBooks", "operate"),
  "financeiro.configuresBooks": none("financeiro.configuresBooks", "configure"),
  "financeiro.financeiroWords": none("financeiro.financeiroWords", "home.title"),
  "financeiro.financeiroHas": none("financeiro.financeiroHas", "home.title"),
  "financeiro.financeiroRefusal": none("financeiro.financeiroRefusal", "not_allowed"),
  "financeiro.financeiroRefusals": none("financeiro.financeiroRefusals"),
  "financeiro.financeiroTemplate": none("financeiro.financeiroTemplate", "home.hint"),
  "biblioteca.bibliotecaWords": none("biblioteca.bibliotecaWords", "library.title"),
  "biblioteca.bibliotecaHas": none("biblioteca.bibliotecaHas", "kind.lei"),
  "biblioteca.bibliotecaRefusal": none("biblioteca.bibliotecaRefusal", "source_exists"),
  "atendimento.addNote": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.addNote")({ conversation: randomUUID(), body: "Nota", mentions: [] })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "conversation_not_found" });
    },
  },
  "atendimento.saveQuickReply": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.saveQuickReply",
      )({ id: randomUUID(), shortcut: "viagens", body: "Texto" })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "reply_not_found" });
    },
  },
  "atendimento.removeQuickReply": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.removeQuickReply")({ id: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(true);
    },
  },
  "atendimento.readRooms": { kind: "loader", run: (d, who) => fn(d, "atendimento.readRooms")(who, randomUUID()) },
  "atendimento.saveRoom": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.saveRoom")({ room: randomUUID(), name: "Viagens", members: [] })) as {
        ok: boolean;
      };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.archiveRoom": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.archiveRoom")({ room: randomUUID(), archive: false })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.postInRoom": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.postInRoom")({ room: randomUUID(), body: "Oi", mentions: [] })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "room_not_found" });
    },
  },
  "atendimento.readRoom": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.readRoom")({ room: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(true);
    },
  },
  "atendimento.acceptWebRisk": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.acceptWebRisk")({ accept: false })) as { ok: boolean };
      expect(done).toHaveProperty("ok");
    },
  },
  "atendimento.beginWebLink": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.beginWebLink")({ accept: true })) as { ok: boolean };
      expect(done).toHaveProperty("ok");
    },
  },
  "atendimento.cancelWebLink": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.cancelWebLink")({ link: randomUUID() })) as { ok: boolean };
      expect(done).toHaveProperty("ok");
    },
  },
  "atendimento.stopNotices": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.stopNotices",
      )({ case: randomUUID(), person: randomUUID(), stop: true })) as {
        ok: boolean;
        code?: string;
      };
      expect(done).toMatchObject({ ok: false, code: "person_not_found" });
    },
  },
  "atendimento.readCaseNotices": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readCaseNotices")(who, randomUUID()),
  },
  "atendimento.readAttendant": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readAttendant")(who, "2099-03-01"),
  },
  "atendimento.saveAttendant": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.saveAttendant")({ name: "Clara" })) as { ok: boolean };
      expect(done).toHaveProperty("ok");
    },
  },
  "atendimento.saveColleague": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.saveColleague",
      )({
        id: randomUUID(),
        name: "Renata Exemplo",
        oabUf: "GO",
        oabNumber: "12345",
        city: "Goiânia",
        phone: "62999990010",
        email: "",
        areas: ["familia"],
        aware: true,
      })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.removeColleague": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.removeColleague")({ id: randomUUID() })) as { ok: boolean };
      expect(done).toHaveProperty("ok");
    },
  },
  "atendimento.assistantWho": none("atendimento.assistantWho", "Escritório Exemplo", null),
  "atendimento.readMeetingHours": { kind: "loader", run: (d, who) => fn(d, "atendimento.readMeetingHours")(who) },
  "atendimento.saveMeetingHours": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.saveMeetingHours",
      )({
        user: randomUUID(),
        minutes: 30,
        gap: 0,
        mode: "call",
        link: "",
        spans: [],
      })) as { ok: boolean; code?: string };
      expect(done).toMatchObject({ ok: false, code: "lawyer_not_found" });
    },
  },
  "atendimento.readCaseMeetings": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readCaseMeetings")(who, randomUUID()),
  },
  "atendimento.decideMeeting": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.decideMeeting")({ meeting: randomUUID(), outcome: "seguir" })) as {
        ok: boolean;
      };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.meetingLine": none("atendimento.meetingLine", {
    status: "to_person",
    lawyer: null,
    starts_at: null,
    mode: null,
    offered: [],
  }),
  "atendimento.scheduleMessage": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.scheduleMessage",
      )({ conversation: randomUUID(), body: "Oi", at: "2099-01-01T12:00:00-03:00" })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.endScheduled": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.endScheduled")({ id: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.readSuggestion": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readSuggestion")(who, randomUUID()),
  },
  "atendimento.askSuggestion": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.askSuggestion")({ conversation: randomUUID() })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.readAttendantTest": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readAttendantTest")(who, randomUUID()),
  },
  "atendimento.readTestCases": { kind: "loader", run: (d, who) => fn(d, "atendimento.readTestCases")(who) },
  "atendimento.sayToAttendantTest": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.sayToAttendantTest")({ test: randomUUID(), text: "Oi", case: null })) as {
        ok: boolean;
      };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.readFirmMessages": {
    kind: "loader",
    run: (d, who) => fn(d, "atendimento.readFirmMessages")(who),
  },
  "atendimento.saveFirmMessage": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.saveFirmMessage")({ key: "nao_existe", body: "Texto." })) as {
        ok: boolean;
      };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.savePushDevice": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(
        d,
        "atendimento.savePushDevice",
      )({
        endpoint: "http://inseguro",
        p256dh: "x",
        auth: "y",
        label: "",
      })) as { ok: boolean };
      expect(done.ok).toBe(false);
    },
  },
  "atendimento.removePushDevice": {
    kind: "action",
    run: async (d) => {
      const done = (await fn(d, "atendimento.removePushDevice")({ endpoint: "https://push.exemplo.test/none" })) as {
        ok: boolean;
      };
      expect(done.ok).toBe(true);
    },
  },
  "atendimento.atendimentoWords": none("atendimento.atendimentoWords", "inbox.title"),
  "atendimento.atendimentoHas": none("atendimento.atendimentoHas", "inbox.title"),
  "atendimento.atendimentoRefusals": none("atendimento.atendimentoRefusals", ["window_closed"]),
  "atendimento.atendimentoDay": none("atendimento.atendimentoDay", "2099-01-01T12:00:00Z"),
  "atendimento.atendimentoWhen": none("atendimento.atendimentoWhen", "2099-01-01T12:00:00Z"),
  "atendimento.atendimentoHour": none("atendimento.atendimentoHour", "2099-01-01T12:00:00Z"),
  "atendimento.atendimentoPhone": none("atendimento.atendimentoPhone", "5562999990000"),
  "casos.casesWords": none("casos.casesWords", "cases.title"),
  "casos.casesHas": none("casos.casesHas", "line.link_to_send"),
  "casos.casesRefusal": none("casos.casesRefusal", "cpf_invalid"),
  "casos.casesRefusals": none("casos.casesRefusals", ["cpf_invalid"]),
  "casos.casesDay": none("casos.casesDay", "2099-01-01"),
  "casos.casesCpf": none("casos.casesCpf", "52998224725"),
  "casos.casesCpfMiddle": none("casos.casesCpfMiddle", "52998224725"),
  "casos.casesPhone": none("casos.casesPhone", "62999990000"),
  "casos.accountDays": none("casos.accountDays", ["01/01/2099: o voo atrasou"]),
  "casos.moneyParts": none("casos.moneyParts", "gastei R$ 120,00"),
  "casos.tidyAccount": none("casos.tidyAccount", "o voo atrasou\n\n\n"),
  "agenda.readAgenda": {
    kind: "loader",
    run: (d, who) => fn(d, "agenda.readAgenda")(who, { kind: "days", from: "2099-03-02", to: "2099-04-12" }),
  },
  "agenda.readAgendaDays": {
    kind: "loader",
    run: (d, who) => fn(d, "agenda.readAgendaDays")(who, "2099-03-02", "2099-04-12"),
  },
  "agenda.readLawsuitChoices": { kind: "loader", run: (d, who) => fn(d, "agenda.readLawsuitChoices")(who, "12") },
  "agenda.readCalendarFeed": { kind: "loader", run: (d) => fn(d, "agenda.readCalendarFeed")(TOKEN) },
  "agenda.readStopLink": { kind: "loader", run: (d) => fn(d, "agenda.readStopLink")(TOKEN) },
  "agenda.setMorningEmail": { kind: "action", run: (d) => settle(fn(d, "agenda.setMorningEmail")({ on: true })) },
  "agenda.startCalendarLink": { kind: "action", run: (d) => settle(fn(d, "agenda.startCalendarLink")({})) },
  "agenda.endCalendarLink": { kind: "action", run: (d) => settle(fn(d, "agenda.endCalendarLink")({})) },
  "agenda.stopMorningEmail": { kind: "action", run: (d) => settle(fn(d, "agenda.stopMorningEmail")(TOKEN)) },
  "agenda.agendaAddDays": none("agenda.agendaAddDays", "2099-03-02", 1),
  "agenda.agendaRangeOf": none("agenda.agendaRangeOf", "mes", "2099-03-02"),
  "agenda.readAgendaItems": none("agenda.readAgendaItems", {}),
  "agenda.todayInBrasilia": none("agenda.todayInBrasilia", new Date(0)),
  "agenda.agendaModeOf": none("agenda.agendaModeOf", "mes"),
  "agenda.readCalendarsOff": none("agenda.readCalendarsOff", "prazos"),
  "agenda.readAgendaDay": none("agenda.readAgendaDay", "2099-03-02"),
  "agenda.readPeopleOff": none("agenda.readPeopleOff", ""),
  "agenda.readMeetingArea": none("agenda.readMeetingArea", ""),
  "agenda.meetingsOfAreaAddress": none("agenda.meetingsOfAreaAddress", randomUUID(), "2099-03", "2099-03-02"),
  "agenda.agendaEvents": none(
    "agenda.agendaEvents",
    { deadlines: [], hearings: [], sessions: [], publications: [], meetings: [], courtDays: [], courtPlaces: [] },
    { kind: "all" },
    { from: "2099-03-02", to: "2099-03-03" },
    "http://localhost",
    new Date(0),
    (key: string) => key,
  ),
  "agenda.writeIcs": none("agenda.writeIcs", "Agenda", []),
  "agenda.agendaDayWords": none("agenda.agendaDayWords", "2099-03-02"),
  "agenda.agendaHas": none("agenda.agendaHas", "page.title"),
  "agenda.agendaIslandWords": none("agenda.agendaIslandWords"),
  "agenda.morningPreview": none(
    "agenda.morningPreview",
    {},
    { userId: "ninguem", wholeFirm: false },
    "2099-03-02",
    new Date(0),
  ),
  "agenda.agendaRefusal": none("agenda.agendaRefusal", "failed"),
  "agenda.agendaSay": none("agenda.agendaSay", "page.title"),
  "agenda.agendaWords": none("agenda.agendaWords", "page.title"),
  // The firm's management (F11; parity TR-051, TR-052, TR-054 to TR-056, TR-080): the numbers, the control of the
  // cases and its cuts, the closing goals and the weekly summary.
  "gestao.readNumbers": { kind: "loader", run: (d, who) => fn(d, "gestao.readNumbers")(who, { tests: false }) },
  "gestao.readControl": {
    kind: "loader",
    run: (d, who) =>
      fn(d, "gestao.readControl")(who, { area: null, tests: false, more: null, cuts: { docs: { step: "documents" } } }),
  },
  "gestao.readGoals": { kind: "loader", run: (d, who) => fn(d, "gestao.readGoals")(who) },
  "gestao.readWeeklyDigest": { kind: "loader", run: (d, who) => fn(d, "gestao.readWeeklyDigest")(who) },
  "gestao.readDigestStopLink": { kind: "loader", run: (d) => fn(d, "gestao.readDigestStopLink")(TOKEN) },
  "gestao.saveClosingGoal": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "gestao.saveClosingGoal",
        )({
          id: null,
          startsOn: "2099-03-01",
          endsOn: "2099-03-31",
          area: null,
          caseType: null,
          target: 5,
        }),
      ),
  },
  "gestao.archiveClosingGoal": {
    kind: "action",
    run: (d) => settle(fn(d, "gestao.archiveClosingGoal")({ id: randomUUID(), archive: true, reason: "Trocada" })),
  },
  "gestao.setWeeklyDigest": { kind: "action", run: (d) => settle(fn(d, "gestao.setWeeklyDigest")({ on: true })) },
  "gestao.stopWeeklyDigest": { kind: "action", run: (d) => settle(fn(d, "gestao.stopWeeklyDigest")(TOKEN)) },
  "gestao.brasiliaToday": none("gestao.brasiliaToday", new Date(0)),
  "gestao.caseAge": none("gestao.caseAge", "documents", "2099-03-01T12:00:00Z", "2099-03-20", {}),
  "gestao.casesHref": none("gestao.casesHref", "tribunal", null, { real: true }),
  "gestao.columnCut": none("gestao.columnCut", "documents", true, "2099-03-01"),
  "gestao.controlCuts": none("gestao.controlCuts", "2099-03-20", true),
  "gestao.cutLabel": none("gestao.cutLabel", { real: true }, (key: string) => key),
  "gestao.cutOf": none("gestao.cutOf", "reais.etapa-documents"),
  "gestao.cutParam": none("gestao.cutParam", { real: true }),
  "gestao.limitsOf": none("gestao.limitsOf", { documents: 10 }),
  "gestao.stockColumns": none("gestao.stockColumns", [], "2099-03-20", {}),
  "gestao.gestaoDay": none("gestao.gestaoDay", "2099-03-20"),
  "gestao.gestaoMoney": none("gestao.gestaoMoney", 12345),
  "gestao.gestaoPercent": none("gestao.gestaoPercent", 0.5),
  "gestao.firstGoalView": none("gestao.firstGoalView", { "em-vigor": 0, proximas: 1, encerradas: 0, arquivadas: 0 }),
  "gestao.goalCounts": none("gestao.goalCounts", [], "2099-03-20"),
  "gestao.closingGoalProgress": none("gestao.closingGoalProgress", { closings: 1, target: 2 }),
  "gestao.goalsOfView": none("gestao.goalsOfView", [], "em-vigor", "2099-03-20"),
  "gestao.goalViewOf": none("gestao.goalViewOf", "2099-03-01", "2099-03-31"),
  "gestao.isGoalView": none("gestao.isGoalView", "em-vigor"),
  "gestao.wholeMonth": none("gestao.wholeMonth", "2099-03-01", "2099-03-31"),
  "gestao.claimStats": none("gestao.claimStats", [], false),
  "gestao.cohorts": none("gestao.cohorts", [], false),
  "gestao.groupStats": none("gestao.groupStats", [], "court", false),
  "gestao.isDimension": none("gestao.isDimension", "court"),
  "gestao.numbersSheet": none("gestao.numbersSheet", [], (key: string) => key, ["Tribunal"]),
  "gestao.rowsOfGroup": none("gestao.rowsOfGroup", [], "court", "TJGO"),
  "gestao.statsOf": none("gestao.statsOf", "", [], false),
  "gestao.winsProjection": none("gestao.winsProjection", [], false, "2099-03-20"),
  "gestao.withinPeriod": none("gestao.withinPeriod", [], null, null),
  "gestao.gestaoDigestEmpty": none("gestao.gestaoDigestEmpty", {
    week: "2099-03-02",
    weekEnd: "2099-03-08",
    testsCounted: false,
    cases: {
      opened: 0,
      openedBefore: 0,
      closings: 0,
      closingsBefore: 0,
      filed: 0,
      filedBefore: 0,
      ended: 0,
      endedBefore: 0,
      going: 0,
    },
    outcomes: { won: 0, partial: 0, lost: 0, settlements: 0, final: 0, received: 0, receivedCents: 0 },
    ahead: { deadlines: 0, hearings: 0 },
    waiting: { attention: 0, overdue: 0, approvals: 0 },
    onejur: { month: "2099-03-01", acts: 0, minutes: 0 },
  }),
  "gestao.gestaoDigestText": none(
    "gestao.gestaoDigestText",
    {
      week: "2099-03-02",
      weekEnd: "2099-03-08",
      testsCounted: false,
      cases: {
        opened: 1,
        openedBefore: 0,
        closings: 0,
        closingsBefore: 0,
        filed: 0,
        filedBefore: 0,
        ended: 0,
        endedBefore: 0,
        going: 1,
      },
      outcomes: { won: 0, partial: 0, lost: 0, settlements: 0, final: 0, received: 0, receivedCents: 0 },
      ahead: { deadlines: 0, hearings: 0 },
      waiting: { attention: 0, overdue: 0, approvals: 0 },
      onejur: { month: "2099-03-01", acts: 0, minutes: 0 },
    },
    "Escritório Viagens",
    (key: string) => key,
  ),
  "gestao.gestaoRefusal": none("gestao.gestaoRefusal", "not_allowed"),
  "gestao.gestaoSay": none("gestao.gestaoSay", "ctl.title"),
  "gestao.gestaoWords": none("gestao.gestaoWords", "ctl.title"),
  "gestao.gestaoTemplate": none("gestao.gestaoTemplate", "goals.progress"),
  // The help and the blog as the operator's articles (F8; parity SP-007, SP-008, SP-028, SP-029).
  "site.readHelpCenter": { kind: "loader", run: (d) => fn(d, "site.readHelpCenter")() },
  "site.readBlog": { kind: "loader", run: (d) => fn(d, "site.readBlog")() },
  "site.readArticle": { kind: "loader", run: (d) => fn(d, "site.readArticle")("help", "como-entrar") },
  "site.readPublishedArticles": { kind: "loader", run: (d) => fn(d, "site.readPublishedArticles")() },
  "site.readArticlesConsole": {
    kind: "loader",
    run: (d, who) => settle(fn(d, "site.readArticlesConsole")(who, randomUUID())),
  },
  "site.saveArticle": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "site.saveArticle",
      )({
        article: null,
        kind: "help",
        slug: "como-entrar",
        title: "Como entrar",
        description: "Do convite ao primeiro acesso, com o segundo fator.",
        body: "",
        group: null,
        author: "",
        tags: [],
      });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.publishArticle": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.publishArticle")({ article: randomUUID(), publish: true });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.deleteArticle": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.deleteArticle")({ article: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.moveArticle": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.moveArticle")({ article: randomUUID(), step: 1 });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.saveArticleGroup": {
    kind: "action",
    run: async (d) => {
      const done = await fn(
        d,
        "site.saveArticleGroup",
      )({ group: null, slug: "primeiros-passos", name: "Primeiros passos" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.deleteArticleGroup": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.deleteArticleGroup")({ group: randomUUID() });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.moveArticleGroup": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.moveArticleGroup")({ group: randomUUID(), step: -1 });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.articleDay": none("site.articleDay", "2099-03-02T12:00:00Z"),
  "site.tagsOf": none("site.tagsOf", "novidades, prazos, novidades"),
  // The public site's frame, its contact and their console (F8; parity SP-011 to SP-014, SP-030, SP-031; D5).
  "site.readSiteFrame": { kind: "loader", run: (d) => fn(d, "site.readSiteFrame")() },
  "site.readSiteLeads": { kind: "loader", run: (d, who) => settle(fn(d, "site.readSiteLeads")(who, 1)) },
  "site.readSiteSettings": { kind: "loader", run: (d, who) => settle(fn(d, "site.readSiteSettings")(who)) },
  "site.sendContact": {
    kind: "action",
    run: async (d) => {
      const sent = (await fn(d, "site.sendContact")(
        { name: "Marta Exemplo", email: "marta@exemplo.test", message: "Quero conhecer o sistema.", website: "" },
        "203.0.113.9",
      )) as { outcome: string };
      expect(sent.outcome).toBe("sent");
    },
  },
  "site.saveSiteSettings": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.saveSiteSettings")({ name: "", cnpj: "", city: "", stage: "contact" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.markLeadAnswered": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.markLeadAnswered")({ lead: randomUUID(), answered: true });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.deleteLead": {
    kind: "action",
    run: async (d) => {
      const done = await fn(d, "site.deleteLead")({ lead: randomUUID(), reason: "Contato de teste" });
      expect(done).toMatchObject({ ok: false, code: "not_operator" });
    },
  },
  "site.networkOf": none("site.networkOf", "203.0.113.9"),
  "site.building": none("site.building"),
  "site.primaryAction": none("site.primaryAction", {
    company: {},
    stage: "contact",
    support: {},
    help: false,
    blog: false,
  }),
  "site.absoluteUrl": none("site.absoluteUrl", "/contato"),
  "site.pageMetadata": none("site.pageMetadata", {
    path: "/contato",
    title: "Contato",
    description: "Fale com a equipe.",
  }),
  "site.siteHas": none("site.siteHas", "nav.contact"),
  "site.siteRefusal": none("site.siteRefusal", "failed"),
  "site.siteWords": none("site.siteWords", "nav.contact"),
  // The team's part "pessoas" (F11): the Time, the admission, the bond, the exit and the payroll.
  "equipe.readTime": { kind: "loader", run: (d, who) => settle(fn(d, "equipe.readTime")(who)) },
  "equipe.readTeamFrame": { kind: "loader", run: (d, who) => settle(fn(d, "equipe.readTeamFrame")(who)) },
  "equipe.readPayroll": { kind: "loader", run: (d, who) => settle(fn(d, "equipe.readPayroll")(who, "2099-01-01")) },
  "equipe.requestAdmissionReading": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.requestAdmissionReading")({ fileId: randomUUID() })),
  },
  "equipe.admitPerson": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.admitPerson")({ name: "Viagens Admitida", bond: "empregado" })),
  },
  "equipe.savePerson": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.savePerson")({ person: randomUUID(), fields: { bond: "prestador" } })),
  },
  "equipe.registerExit": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.registerExit")({ person: randomUUID(), on: "2099-01-10", reason: "Viagens sai" })),
  },
  "equipe.requestPayrollReading": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.requestPayrollReading")({ month: "2099-01", fileId: randomUUID() })),
  },
  "equipe.savePayrollLine": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.savePayrollLine")({ line: randomUUID(), fields: { net_cents: 100 } })),
  },
  "equipe.closePayroll": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.closePayroll")({ month: "2099-01", payOn: "2099-02-05" })),
  },
  "equipe.admissionReadingWords": none("equipe.admissionReadingWords"),
  "equipe.payrollReadingWords": none("equipe.payrollReadingWords", false),
  "equipe.bondOptions": none("equipe.bondOptions"),
  "equipe.bondWord": none("equipe.bondWord", "empregado"),
  "equipe.payWayWord": none("equipe.payWayWord", "estagiario"),
  "equipe.cpfMiddle": none("equipe.cpfMiddle", "12345678909"),
  "equipe.cpfWhole": none("equipe.cpfWhole", "12345678909"),
  "equipe.dayWord": none("equipe.dayWord", "2099-01-10"),
  "equipe.instantDay": none("equipe.instantDay", new Date()),
  "equipe.pessoasRefusal": none("equipe.pessoasRefusal", "not_allowed"),
  "equipe.pessoasRefusals": none("equipe.pessoasRefusals"),
  "equipe.payrollMoney": none("equipe.payrollMoney", 100),
  // The team's part "vagas" (F11): the vacancies, the candidates and the vacancy's public page.
  "equipe.readHiring": { kind: "loader", run: (d, who) => settle(fn(d, "equipe.readHiring")(who, null)) },
  "equipe.readHiringSeen": { kind: "loader", run: (d, who) => settle(fn(d, "equipe.readHiringSeen")(who)) },
  "equipe.readCandidate": { kind: "loader", run: (d, who) => settle(fn(d, "equipe.readCandidate")(who, randomUUID())) },
  "equipe.readVacancyPage": { kind: "loader", run: (d) => settle(fn(d, "equipe.readVacancyPage")(TOKEN)) },
  "equipe.saveVacancy": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "equipe.saveVacancy",
        )({
          id: null,
          title: "Viagens vaga",
          bond: null,
          cost_center_id: null,
          about: "",
          criteria: [],
          interviewers: [],
        }),
      ),
  },
  "equipe.publishVacancy": { kind: "action", run: (d) => settle(fn(d, "equipe.publishVacancy")({ id: randomUUID() })) },
  "equipe.closeVacancy": { kind: "action", run: (d) => settle(fn(d, "equipe.closeVacancy")({ id: randomUUID() })) },
  "equipe.startResumeUpload": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.startResumeUpload")({ name: "Viagens.pdf", mime: "application/pdf", bytes: 10 })),
  },
  "equipe.addCandidate": {
    kind: "action",
    run: (d) =>
      settle(
        fn(
          d,
          "equipe.addCandidate",
        )({ vacancy: randomUUID(), source: "manual", name: "Viagens Candidata", email: "", phone: "", file: null }),
      ),
  },
  "equipe.moveCandidate": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.moveCandidate")({ candidate: randomUUID(), stage: "triagem" })),
  },
  "equipe.candidateNotFollowed": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.candidateNotFollowed")({ candidate: randomUUID() })),
  },
  "equipe.correctMark": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.correctMark")({ mark: randomUUID(), state: "met", reason: "Viagens corrige" })),
  },
  "equipe.commentCandidate": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.commentCandidate")({ candidate: randomUUID(), body: "Viagens comenta" })),
  },
  "equipe.leaveTalentBank": {
    kind: "action",
    run: (d) => settle(fn(d, "equipe.leaveTalentBank")({ candidate: randomUUID() })),
  },
  "equipe.startApplicationUpload": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "equipe.startApplicationUpload")(TOKEN, { name: "Viagens.pdf", mime: "application/pdf", bytes: 10 }),
      ),
  },
  "equipe.applyToVacancy": {
    kind: "action",
    run: (d) =>
      settle(
        fn(d, "equipe.applyToVacancy")(TOKEN, {
          name: "Viagens Candidata",
          email: "viagens@exemplo.test",
          phone: "62999990001",
          bank: false,
          bank_text: "",
          file: randomUUID(),
        }),
      ),
  },
  "equipe.addCandidateWords": none("equipe.addCandidateWords"),
  "equipe.candidateActWords": none("equipe.candidateActWords"),
  "equipe.candidatesBoardWords": none("equipe.candidatesBoardWords"),
  "equipe.eventWord": none("equipe.eventWord", { kind: "candidate.read", detail: {}, by: null }),
  "equipe.factorWords": none("equipe.factorWords"),
  "equipe.markWord": none("equipe.markWord", "met"),
  "equipe.readingCodeWord": none("equipe.readingCodeWord", "unreadable"),
  "equipe.readingWord": none("equipe.readingWord", "read"),
  "equipe.sourceWord": none("equipe.sourceWord", "site"),
  "equipe.stageWord": none("equipe.stageWord", "triagem"),
  "equipe.vacancyBondWord": none("equipe.vacancyBondWord", "associado"),
  "equipe.vacancyFormWords": none("equipe.vacancyFormWords"),
  "equipe.vacancyPageWords": none("equipe.vacancyPageWords", "Escritório Viagens"),
  "equipe.vagasRefusal": none("equipe.vagasRefusal", "not_found"),
  "equipe.vagasRefusals": none("equipe.vagasRefusals"),
  // The team's own words, shared by its parts "pessoas" and "vagas".
  "equipe.t": none("equipe.t", "error.failed"),
  "equipe.refusal": none("equipe.refusal", "failed"),
};

function budgetOf(name: string, kind: Exclude<Call["kind"], "none">): number {
  return (
    budgets.trips.exceptions[name]?.transactions ??
    (kind === "loader" ? budgets.trips.perLoader : budgets.trips.perAction)
  );
}

describe.skipIf(!url)("the trips of each loader and action", () => {
  let admin: Sql;
  let db: typeof import("./db.ts");
  let doors: Doors;
  let who: Claims;
  const firms: string[] = [];
  const made: string[] = [];

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    db = await import("./db.ts");
    const storage = await import("./storage.ts");
    storage.replaceObjectStore(() => new FakeObjectStore({ maxBytes: 1024 }));
    doors = {};
    for (const domain of readdirSync(domainsRoot)) {
      const door = path.join(domainsRoot, domain, "index.ts");
      if (existsSync(door)) doors[domain] = (await import(door)) as Door;
    }
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    const [person] = await admin`select tests.person('viagens.a') as id`;
    const [firm] = await admin`select tests.firm('Escritório Viagens A', ${person!.id}) as id`;
    firms.push(firm!.id as string);
    const [row] = await admin`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person!.id}, now(), now(), 'aal2') returning id`;
    who = { sub: person!.id as string, role: "authenticated", aal: "aal2", session_id: row!.id as string };
    session.claims = who;
  });

  afterAll(async () => {
    const storage = await import("./storage.ts");
    storage.replaceObjectStore(null);
    session.claims = null;
    if (!admin) return;
    await admin`delete from ops.jobs where key = any(${made}::text[])`;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
    await admin.end({ timeout: 5 });
  });

  it("calls every function each domain's door exports, and nothing the doors do not have", () => {
    const exported = Object.entries(doors).flatMap(([domain, door]) =>
      Object.entries(door)
        // A view (a component, named in PascalCase) reads only what a loader gave it: the loaders are counted.
        .filter(([name, value]) => typeof value === "function" && /^[a-z]/u.test(name))
        .map(([name]) => `${domain}.${name}`),
    );
    expect(exported.length).toBeGreaterThan(0);
    expect(
      exported.filter((name) => !(name in CALLS)),
      "add the function to CALLS, with its budget",
    ).toEqual([]);
    expect(
      Object.keys(CALLS).filter((name) => !exported.includes(name)),
      "a call of a function no door has",
    ).toEqual([]);
    expect(
      Object.keys(budgets.trips.exceptions).filter((name) => !(name in CALLS)),
      "an exception for a function no door has",
    ).toEqual([]);
  });

  it.each(Object.keys(CALLS))("%s opens at most its budget of transactions", async (name) => {
    const call = CALLS[name]!;
    const { transactions } = await db.counted(() => call.run(doors, who, made));
    if (call.kind === "none") {
      expect(transactions).toBe(0);
      return;
    }
    expect(transactions).toBeGreaterThan(0);
    expect(transactions).toBeLessThanOrEqual(budgetOf(name, call.kind));
  });

  it("counts every transaction of the work it wraps, and none outside it", async () => {
    const { transactions } = await db.counted(async () => {
      await fn(doors, "plataforma.readFrame")(who);
      await fn(doors, "plataforma.readMarks")(who);
    });
    expect(transactions).toBe(2);
    const outside = await db.counted(async () => {});
    expect(outside.transactions).toBe(0);
  });
});
