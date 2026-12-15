import { writeWorkbook } from "@onejur/documents/xlsx-write";
import { readXlsx } from "@onejur/import/xlsx";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  leftText,
  PORTFOLIO_COLUMN_KEYS,
  PORTFOLIO_SHEETS,
  PORTFOLIO_VALUE_FIELDS,
  portfolioBegunOf,
  portfolioFileName,
  portfolioLine,
  portfolioPageOf,
  portfolioWorkbook,
  refusalText,
  rowsText,
  type PortfolioSheet,
} from "./portfolio.ts";
import { portfolioWords } from "./portfolio-words.ts";

const words = portfolioWords();

describe("what the database answers", () => {
  it("reads a beginning, a refusal with its limit and anything else as a failure", () => {
    const counts = {
      clientes: 2,
      casos: 3,
      processos: 1,
      prazos: 0,
      audiencias: 1,
      documentos: 4,
      lancamentos: 5,
      contas: 2,
    };
    expect(portfolioBegunOf({ ok: true, export: 42, counts, left: 2 })).toEqual({
      ok: true,
      export: "42",
      counts,
      left: 2,
    });
    expect(portfolioBegunOf({ ok: false, code: "daily_limit", limit: 3 })).toEqual({
      ok: false,
      code: "daily_limit",
      limit: 3,
    });
    expect(portfolioBegunOf({ ok: false, code: "too_many", limit: 300000, sheet: "casos" })).toEqual({
      ok: false,
      code: "too_many",
      limit: 300000,
      sheet: "casos",
    });
    expect(portfolioBegunOf({ ok: true, export: 42, counts: { clientes: 1 } })).toEqual({ ok: false, code: "failed" });
    expect(portfolioBegunOf({ ok: false, code: "something_new" })).toEqual({ ok: false, code: "failed" });
    expect(portfolioBegunOf(null)).toEqual({ ok: false, code: "failed" });
  });

  it("reads a page, and a read that is no page is never a sheet with nothing", () => {
    expect(portfolioPageOf({ rows: [{ name: "Maria" }], more: false })).toEqual({
      rows: [{ name: "Maria" }],
      more: false,
    });
    expect(portfolioPageOf({ rows: [], more: false })).toEqual({ rows: [], more: false });
    expect(portfolioPageOf({ rows: [1], more: false })).toBeNull();
    expect(portfolioPageOf({ rows: [] })).toBeNull();
    expect(portfolioPageOf({ code: "failed" })).toBeNull();
  });
});

describe("the words", () => {
  it("say every sheet, column and value the database writes, never a key", () => {
    for (const sheet of PORTFOLIO_SHEETS) {
      expect(words.sheets[sheet].name).not.toMatch(/^portfolio\./u);
      expect(words.sheets[sheet].goes).not.toMatch(/^portfolio\./u);
    }
    for (const key of PORTFOLIO_COLUMN_KEYS) expect(words.columns[key], key).not.toMatch(/^portfolio\./u);
    for (const field of PORTFOLIO_VALUE_FIELDS)
      expect(Object.keys(words.values[field]).length, field).toBeGreaterThan(0);
    expect(words.values.stage.documents).toBe("Documentos");
    expect(words.values.mode.videoconferencia).toBe("Por vídeo");
    expect(words.columns.confirmed_alone).toBe("Confirmado pelo OneJur");
    for (const code of ["failed", "not_allowed", "factor_due", "in_visit", "empty", "daily_limit_one", "too_many"]) {
      expect(words.refusals[code], code).not.toMatch(/^portfolio\./u);
    }
  });

  it("count in the singular and the plural, with the thousands apart", () => {
    expect(rowsText(1, words)).toBe("1 linha");
    expect(rowsText(1234, words)).toBe("1.234 linhas");
    expect(leftText(0, words)).toBe(words.leftNone);
    expect(leftText(1, words)).toBe("Hoje ainda dá para levar a carteira mais 1 vez.");
    expect(leftText(2, words)).toBe("Hoje ainda dá para levar a carteira mais 2 vezes.");
    expect(refusalText({ code: "daily_limit", limit: 1 }, words)).toContain("1 vez hoje");
    expect(refusalText({ code: "daily_limit", limit: 3 }, words)).toContain("3 vezes hoje");
    expect(refusalText({ code: "too_many", limit: 300000, sheet: "casos" }, words)).toContain(
      "A folha Casos tem mais de 300.000 linhas",
    );
    expect(refusalText({ code: "not_allowed" }, words)).toBe("Só quem decide pelo escritório leva a carteira inteira.");
  });
});

/** One row of each sheet, as api.portfolio_page writes them, with invented people only. */
const ROWS: Record<PortfolioSheet, Record<string, unknown>> = {
  clientes: {
    name: "Maria da Silva Teste",
    cpf: "52998224725",
    birth_date: "1990-04-02",
    email: "maria@exemplo.test",
    phone: "62999990001",
    postal_code: "74000000",
    city: "Goiânia",
    uf: "GO",
    cases: [1, 3],
    created_at: "2026-12-10 09:15",
    erased_on: null,
  },
  casos: {
    number: 1,
    client: "Maria da Silva Teste",
    area: "Consumidor",
    case_type: "Cobrança indevida",
    stage: "documents",
    origin: "conversation",
    opened_at: "2026-12-10 09:16",
    is_test: true,
  },
  processos: {
    case: 1,
    cnj: "00000018820998090001",
    court: "TJGO",
    kind: "juizado",
    status: "filed",
    system: "projudi",
    forum_city: "Anápolis",
    forum_uf: "GO",
    claimants: "Maria da Silva Teste",
    claim_cents: 1_000_050,
    lawyers: [
      { name: "Pessoa A", uf: "GO", number: "12345" },
      { name: "Pessoa B", uf: null, number: null },
    ],
  },
  prazos: {
    case: 1,
    cnj: "00000018820998090001",
    court: "TJGO",
    title: "Réplica",
    start_on: "2099-03-01",
    days: 15,
    counting: "business",
    due_on: "2099-03-20",
    status: "open",
    origin: "publication",
    confirmed_alone: true,
  },
  audiencias: {
    case: 1,
    cnj: "00000018820998090001",
    court: "TJGO",
    kind: "conciliacao",
    day: "2099-03-20",
    time: "09:30",
    zone: "America/Manaus",
    mode: "videoconferencia",
    attendee: "Pessoa A",
    status: "held",
    result: "sem_acordo",
    settlement_cents: null,
  },
  documentos: {
    case: 1,
    person: "Maria da Silva Teste",
    kind: "identity",
    state: "accepted",
    source: "client",
    name: "identidade.pdf",
    mime: "application/pdf",
    bytes: 2048,
    pages: 1,
    sent_at: "2026-12-10 09:20",
  },
  lancamentos: {
    occurred_on: "2099-03-10",
    competence_on: "2099-03-01",
    account: "Caixa",
    entry_kind: "income",
    category: "Honorários contratuais",
    center: "Consumidor",
    cents: 150000,
    counterparty: "Maria da Silva Teste",
    description: null,
    case: 1,
    by_one: true,
    cancelled_at: null,
    cancelled_reason: null,
  },
  contas: {
    direction: "receive",
    bill_status: "written_off",
    counterparty: "Maria da Silva Teste",
    description: "Parcela 1 de 3",
    category: "Honorários contratuais",
    case: 1,
    cents: 50000,
    paid_cents: 0,
    due_on: "2099-03-10",
    competence_on: "2099-03-01",
    paid_on: null,
    closed_reason: "Acordo desfeito",
    by_one: false,
  },
};

describe("the lines", () => {
  it("say each value in the screens' words, as people write it", () => {
    const client = portfolioLine("clientes", ROWS.clientes, words);
    expect(client.slice(0, 3)).toEqual(["Maria da Silva Teste", "529.982.247-25", "1990-04-02"]);
    expect(client).toContain("(62) 99999-0001");
    expect(client).toContain("74000-000");
    expect(client).toContain("1, 3");
    expect(portfolioLine("casos", ROWS.casos, words)).toEqual([
      1,
      "Maria da Silva Teste",
      "Consumidor",
      "Cobrança indevida",
      "Documentos",
      "Pela conversa",
      null,
      "2026-12-10 09:16",
      null,
      "Sim",
    ]);
    const lawsuit = portfolioLine("processos", ROWS.processos, words);
    expect(lawsuit.slice(0, 6)).toEqual([
      1,
      "0000001-88.2099.8.09.0001",
      "TJGO",
      "Juizado especial",
      "Protocolado",
      "Projudi",
    ]);
    expect(lawsuit).toContain("Anápolis/GO");
    expect(lawsuit).toContain(10000.5);
    expect(lawsuit).toContain("Pessoa A (OAB/GO 12.345), Pessoa B");
    const hearing = portfolioLine("audiencias", ROWS.audiencias, words);
    expect(hearing.slice(3, 8)).toEqual(["Conciliação", "2099-03-20", "09:30", "Horário de Manaus", "Por vídeo"]);
    expect(hearing).toContain("Realizada");
    expect(hearing).toContain("Sem acordo");
    expect(portfolioLine("audiencias", { ...ROWS.audiencias, zone: "America/Sao_Paulo" }, words)).toContain(
      "Horário de Brasília",
    );
    expect(portfolioLine("prazos", ROWS.prazos, words)).toContain("Dias úteis");
    expect(portfolioLine("documentos", ROWS.documentos, words).slice(0, 5)).toEqual([
      1,
      "Maria da Silva Teste",
      "Documento de identidade",
      "Aceito",
      "Cliente",
    ]);
    // The books (FI-076): the kind and where a bill stands in words, the values in reais.
    expect(portfolioLine("lancamentos", ROWS.lancamentos, words).slice(0, 7)).toEqual([
      "2099-03-10",
      "2099-03-01",
      "Caixa",
      "Receita",
      "Honorários contratuais",
      "Consumidor",
      1500,
    ]);
    expect(portfolioLine("contas", ROWS.contas, words).slice(0, 2)).toEqual(["Receber", "Dada em baixa"]);
    // A value the catalog does not know yet stays as the database wrote it.
    expect(portfolioLine("casos", { ...ROWS.casos, stage: "new_stage" }, words)[4]).toBe("new_stage");
  });
});

describe("the workbook", () => {
  const lines = Object.fromEntries(
    PORTFOLIO_SHEETS.map((sheet) => [sheet, [portfolioLine(sheet, ROWS[sheet], words)]]),
  ) as Record<PortfolioSheet, ReturnType<typeof portfolioLine>[]>;
  const sheets = portfolioWorkbook({
    firm: "Escritório de Teste",
    made: { day: "15/12/2026", time: "10:30" },
    lines,
    words,
  });

  it("opens on what it is: whose, when, the personal data it holds and how many rows each sheet has", () => {
    expect(sheets.map((sheet) => sheet.sheet)).toEqual([
      "Sobre este arquivo",
      "Clientes",
      "Casos",
      "Processos",
      "Prazos",
      "Audiências",
      "Documentos",
      "Lançamentos",
      "Contas",
    ]);
    const about = sheets[0]!;
    expect(about.plain).toBe(true);
    expect(about.columns.map((column) => column.title)).toEqual(["Carteira do escritório", "Escritório de Teste"]);
    expect(about.rows[0]).toEqual(["Dados pessoais", words.about.careLine]);
    expect(about.rows[1]).toEqual(["Feita em", "15/12/2026 às 10:30, horário de Brasília"]);
    expect(about.rows).toContainEqual(["Audiências", "1 linha"]);
    expect(String(about.rows.flat().join(" "))).toContain("nunca os arquivos");
  });

  it("is a zip of every sheet, in order, the first what opens, and reads back", () => {
    const bytes = writeWorkbook(sheets);
    const files = Object.fromEntries(Object.entries(unzipSync(bytes)).map(([name, part]) => [name, strFromU8(part)]));
    expect([...files["xl/workbook.xml"]!.matchAll(/<sheet name="([^"]+)"/gu)].map((m) => m[1])).toEqual(
      sheets.map((sheet) => sheet.sheet),
    );
    expect(Object.keys(files).filter((name) => name.startsWith("xl/worksheets/"))).toHaveLength(9);
    expect(files["xl/worksheets/sheet2.xml"]).toContain("529.982.247-25");
    expect(files["xl/worksheets/sheet6.xml"]).toContain("Horário de Manaus");
    const back = readXlsx(bytes);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.table.headers).toEqual(["Carteira do escritório", "Escritório de Teste"]);
  });

  it("is named after the firm and the day, with no mark a file system refuses", () => {
    expect(portfolioFileName("Escritório São João & Filhos", "2026-12-15", words)).toBe(
      "carteira-escritorio-sao-joao-filhos-2026-12-15.xlsx",
    );
  });
});
