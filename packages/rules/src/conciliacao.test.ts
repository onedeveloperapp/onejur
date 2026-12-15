import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CONCILIACAO_KNOBS,
  conciliacaoKnobs,
  decidedRule,
  decideLines,
  formatCents,
  isClientMoney,
  lineKey,
  lineKeys,
  maskMemo,
  ofxDay,
  parseCents,
  readOfx,
  readStatementPdfOutput,
  type ConciliacaoCandidates,
  type PendingLine,
} from "./conciliacao.ts";

describe("money as whole cents", () => {
  const cases: [string, number | null][] = [
    ["1.234,56", 123456],
    ["1,234.56", 123456],
    ["-1234.56", -123456],
    ["R$ 10,00", 1000],
    ["10,5", 1050],
    ["1.234", 123400],
    ["-0,01", -1],
    ["(15,90)", -1590],
    ["150.00-", -15000],
    ["abc", null],
    ["", null],
    ["12,3,4", null],
    ["1.234.567,89", 123456789],
  ];
  for (const [text, cents] of cases) {
    it(`reads ${JSON.stringify(text)}`, () => assert.equal(parseCents(text), cents));
  }
  it("writes cents as a person reads them", () => {
    assert.equal(formatCents(123456), "R$ 1.234,56");
    assert.equal(formatCents(-1000), "-R$ 10,00");
    assert.equal(formatCents(5), "R$ 0,05");
  });
});

const SGML = `OFXHEADER:100
DATA:OFXSGML
<OFX>
<BANKMSGSRSV1><STMTTRNRS><STMTRS>
<BANKACCTFROM><BANKID>0341<ACCTID>12345-6<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST>
<DTSTART>20261101000000[-3:BRT]
<DTEND>20261130000000[-3:BRT]
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261103120000[-3:BRT]
<TRNAMT>2500.00
<FITID>A1
<MEMO>TED ALVARA JUDICIAL TJGO
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261104
<TRNAMT>-189.90
<FITID>A2
<MEMO>PAG BOLETO ENERGIA
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261105
<TRNAMT>0
<FITID>A3
<MEMO>NADA
</STMTTRN>
</BANKTRANLIST>
<LEDGERBAL><BALAMT>12310.10<DTASOF>20261130</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

describe("an OFX statement", () => {
  it("reads a bank's SGML statement as the bank wrote it", () => {
    const read = readOfx(SGML);
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.statement.kind, "bank");
    assert.deepEqual(read.statement.account, { bank: "0341", number: "12345-6" });
    assert.equal(read.statement.startsOn, "2026-11-01");
    assert.equal(read.statement.endsOn, "2026-11-30");
    assert.deepEqual(read.statement.balance, { cents: 1231010, on: "2026-11-30" });
    // A line with no value is left out, never guessed.
    assert.deepEqual(read.statement.lines, [
      { bankId: "A1", postedOn: "2026-11-03", cents: 250000, memo: "TED ALVARA JUDICIAL TJGO" },
      { bankId: "A2", postedOn: "2026-11-04", cents: -18990, memo: "PAG BOLETO ENERGIA" },
    ]);
  });

  it("reads an XML card statement, closed tags and entities", () => {
    const xml = `<?xml version="1.0"?><OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS>
<CCACCTFROM><ACCTID>4111</ACCTID></CCACCTFROM><BANKTRANLIST>
<STMTTRN><DTPOSTED>20261010</DTPOSTED><TRNAMT>-42,50</TRNAMT><FITID>X</FITID><NAME>Livraria &amp; Cia</NAME></STMTTRN>
</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;
    const read = readOfx(xml);
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.statement.kind, "card");
    assert.deepEqual(read.statement.lines, [
      { bankId: "X", postedOn: "2026-10-10", cents: -4250, memo: "Livraria & Cia" },
    ]);
  });

  it("says what is no statement", () => {
    assert.deepEqual(readOfx("data;valor\n2026-01-01;10"), { ok: false, code: "not_ofx" });
    assert.deepEqual(readOfx("<OFX><BANKTRANLIST></BANKTRANLIST></OFX>"), { ok: false, code: "no_lines" });
    assert.equal(ofxDay("20260231"), null);
  });
});

describe("a line's key, a client's money and a memo for the model", () => {
  it("keys a line by its day, value and memo as the rules compare it", () => {
    assert.equal(
      lineKey({ postedOn: "2026-11-03", cents: 100, memo: "  Pix  RECEBIDO João " }),
      "2026-11-03|100|pix recebido joao",
    );
  });

  it("sets a court's money apart from revenue, by rule", () => {
    assert.equal(isClientMoney({ cents: 250000, memo: "TED ALVARA JUDICIAL TJGO" }), true);
    assert.equal(isClientMoney({ cents: 90000, memo: "Levantamento dep. judicial" }), true);
    assert.equal(isClientMoney({ cents: 50000, memo: "PIX RECEBIDO HONORARIOS" }), false);
    // A debit is never a client's money arriving.
    assert.equal(isClientMoney({ cents: -250000, memo: "ALVARA" }), false);
  });

  it("gives each line the base a repetition shares and a key of its own, the same for the same file", () => {
    const lines = [
      { bankId: null, postedOn: "2026-10-05", cents: -1500, memo: "TARIFA PACOTE" },
      { bankId: null, postedOn: "2026-10-05", cents: -1500, memo: "Tarifa  pacote" },
      { bankId: "F9", postedOn: "2026-10-05", cents: -1500, memo: "TARIFA PACOTE" },
      { bankId: null, postedOn: "2026-10-06", cents: -1500, memo: "TARIFA PACOTE" },
    ];
    const keys = lineKeys(lines);
    assert.deepEqual(
      keys.map((one) => one.key),
      [
        "2026-10-05|-1500|tarifa pacote|#1",
        "2026-10-05|-1500|tarifa pacote|#2",
        "2026-10-05|-1500|tarifa pacote|id:F9",
        "2026-10-06|-1500|tarifa pacote|#1",
      ],
    );
    assert.equal(keys[0]?.base, "2026-10-05|-1500|tarifa pacote");
    assert.deepEqual(lineKeys(lines), keys);
  });

  it("takes out what identifies a person or an account, and keeps what says what the line is", () => {
    assert.equal(maskMemo("PIX RECEBIDO 123.456.789-09 MARIA"), "PIX RECEBIDO [CPF] MARIA");
    assert.equal(maskMemo("TED 12.345.678/0001-95 ENERGIA SA"), "TED [CNPJ] ENERGIA SA");
    assert.equal(maskMemo("TRANSF AG 0341 CC 99999-1"), "TRANSF AG 0341 CC [número]");
    assert.match(maskMemo("DOC 0012345678 FORNECEDOR"), /^DOC \[[a-zú]+\] FORNECEDOR$/u);
    assert.equal(maskMemo("TARIFA PACOTE SERVICOS"), "TARIFA PACOTE SERVICOS");
    assert.equal(maskMemo("contato@exemplo.invalid"), "[e-mail]");
  });
});

describe("a statement or a card bill in PDF, read by OneJur", () => {
  const statement = {
    tipo: "extrato",
    inicio: "2026-10-01",
    fim: "2026-10-31",
    saldo_inicial_centavos: 100_000,
    saldo_final_centavos: 238_710,
    tem_saldos: true,
    linhas: [
      { data: "2026-10-05", descricao: "PIX RECEBIDO MARIA TESTE", valor_centavos: 150_000 },
      { data: "2026-10-10", descricao: "PAGAMENTO ENERGIA", valor_centavos: -18_990 },
      { data: "2026-10-20", descricao: "TARIFA PACOTE", valor_centavos: 7_700 },
    ],
    observacoes: "",
  };

  it("keeps a statement whose lines take its opening balance to its closing one", () => {
    const read = readStatementPdfOutput(statement);
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.kind, "bank");
    assert.deepEqual(read.balance, { cents: 238_710, on: "2026-10-31" });
    assert.deepEqual(
      read.lines.map((line) => line.cents),
      [150_000, -18_990, 7_700],
    );
  });

  it("refuses a statement one cent off, and says by how much", () => {
    assert.deepEqual(readStatementPdfOutput({ ...statement, saldo_final_centavos: 238_711 }), {
      ok: false,
      code: "unbalanced",
      differenceCents: -1,
    });
  });

  it("keeps a card bill whose lines, their sign turned, are its total", () => {
    const read = readStatementPdfOutput({
      tipo: "fatura",
      inicio: "",
      fim: "",
      saldo_inicial_centavos: 0,
      saldo_final_centavos: 45_090,
      tem_saldos: true,
      linhas: [
        { data: "2026-10-02", descricao: "SOFTWARE TESTE", valor_centavos: -29_900 },
        { data: "2026-10-12", descricao: "PAPELARIA TESTE", valor_centavos: -15_190 },
      ],
      observacoes: "",
    });
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.deepEqual([read.kind, read.balance, read.startsOn, read.endsOn], ["card", null, "2026-10-02", "2026-10-12"]);
  });

  it("refuses what is no statement, a statement with no balances and a line not read whole", () => {
    assert.deepEqual(readStatementPdfOutput({ ...statement, tipo: "outro" }), { ok: false, code: "not_statement" });
    assert.deepEqual(readStatementPdfOutput({ ...statement, tem_saldos: false }), { ok: false, code: "no_balances" });
    assert.deepEqual(
      readStatementPdfOutput({
        ...statement,
        linhas: [...statement.linhas, { data: "2026-10-31", descricao: "", valor_centavos: 100 }],
      }),
      { ok: false, code: "unbalanced" },
    );
  });
});

describe("conciliacao-v1", () => {
  const none: ConciliacaoCandidates = { shares: [], releases: [], bills: [], entries: [], lines: [], rules: [] };
  const line = (id: string, postedOn: string, cents: number, memo: string, accountId = "bank"): PendingLine => ({
    id,
    accountId,
    postedOn,
    cents,
    memo,
  });

  it("reads its tolerances as data, each within its range, else its own", () => {
    assert.deepEqual(conciliacaoKnobs(null), CONCILIACAO_KNOBS);
    const knobs = conciliacaoKnobs({ match_days: 3, transfer_days: -1, client_money_words: ["rpv"] });
    assert.equal(knobs.matchDays, 3);
    assert.equal(knobs.transferDays, CONCILIACAO_KNOBS.transferDays);
    assert.deepEqual(knobs.clientMoneyWords, ["rpv"]);
    assert.equal(decidedRule("bill"), "conciliacao-v1:bill");
  });

  it("passes on a client's part owed by the middle of the CPF or the ends of the name", () => {
    const shares = [
      { id: "s1", payableCents: 80_000, dueOn: "2026-11-10", cpf: "12345678909", name: "Maria Teste da Silva" },
      { id: "s2", payableCents: 50_000, dueOn: "2026-11-10", cpf: null, name: "Joana Exemplo Souza" },
    ];
    const decided = decideLines(
      [
        line("a", "2026-11-05", -80_000, "PIX ENVIADO ***.456.789-** MARIA"),
        line("b", "2026-11-06", -50_000, "PIX ENVIADO JOANA SOUZA"),
        line("c", "2026-11-07", -50_000, "PIX ENVIADO JOANA"),
      ],
      { ...none, shares },
    );
    assert.deepEqual(decided, [
      { lineId: "a", step: "share", shareId: "s1" },
      { lineId: "b", step: "share", shareId: "s2" },
    ]);
  });

  it("reads a client's money by the words, and the alvará by the lawsuit's number or the only value it fits", () => {
    const cnj = "00012342320998090001";
    const releases = [
      { factId: "f1", orderedOn: "2026-10-01", orderedCents: 100_000, cnj },
      { factId: "f2", orderedOn: "2026-10-01", orderedCents: 300_000, cnj: "00099998020998090001" },
      { factId: "f3", orderedOn: "2026-10-01", orderedCents: 310_000, cnj: "00088886120998090001" },
    ];
    const decided = decideLines(
      [
        line("a", "2026-11-03", 104_000, `TED ALVARA ${cnj}`),
        line("b", "2026-11-04", 120_000, "LEVANTAMENTO JUDICIAL"),
        line("c", "2026-11-05", 320_000, "ALVARA JUDICIAL"),
        line("d", "2026-11-06", 900_000, "RPV TRF1"),
      ],
      { ...none, releases },
    );
    assert.deepEqual(decided, [
      { lineId: "a", step: "release", factId: "f1" },
      // Above the band of the only alvará left of its size: a client's money, never revenue, with no alvará.
      { lineId: "b", step: "client_money" },
      // Two alvarás it fits: a person says which.
      { lineId: "c", step: "client_money" },
      { lineId: "d", step: "client_money" },
    ]);
  });

  it("pays an open bill within its days, with fine and interest after its day or a discount up to it", () => {
    const bills = [
      { id: "exact", direction: "pay" as const, restCents: 18_990, dueOn: "2026-11-10" },
      { id: "late", direction: "pay" as const, restCents: 10_000, dueOn: "2026-11-01" },
      { id: "early", direction: "receive" as const, restCents: 50_000, dueOn: "2026-11-20" },
      { id: "far", direction: "pay" as const, restCents: 7_000, dueOn: "2026-06-01" },
    ];
    const decided = decideLines(
      [
        line("a", "2026-11-04", -18_990, "PAG BOLETO ENERGIA"),
        line("b", "2026-11-08", -11_500, "PAG BOLETO ALUGUEL"),
        line("c", "2026-11-15", 46_000, "PIX RECEBIDO"),
        line("d", "2026-11-09", -7_000, "PAG BOLETO"),
        line("e", "2026-11-09", -12_500, "PAG BOLETO"),
      ],
      { ...none, bills },
    );
    assert.deepEqual(decided, [
      { lineId: "a", step: "bill", billId: "exact", baseCents: 18_990, extraCents: 0, discountCents: 0 },
      { lineId: "b", step: "bill", billId: "late", baseCents: 10_000, extraCents: 1_500, discountCents: 0 },
      { lineId: "c", step: "bill", billId: "early", baseCents: 46_000, extraCents: 0, discountCents: 4_000 },
    ]);
  });

  it("joins an entry written by hand once, pairs a transfer between two accounts, and applies the longest rule", () => {
    const decided = decideLines(
      [
        line("a", "2026-11-04", -30_000, "PIX ENVIADO"),
        line("b", "2026-11-05", -30_000, "PIX ENVIADO"),
        line("c", "2026-11-06", -200_000, "TED MESMA TITULARIDADE"),
        line("d", "2026-11-07", -3_590, "TARIFA PACOTE SERVICOS"),
        line("e", "2026-11-07", 5_000, "TARIFA ESTORNO"),
      ],
      {
        ...none,
        entries: [{ id: "en", accountId: "bank", cents: -30_000, occurredOn: "2026-11-02" }],
        lines: [line("x", "2026-11-07", 200_000, "TED RECEBIDA", "cash")],
        rules: [
          { id: "short", words: "tarifa", direction: "out" },
          { id: "long", words: "tarifa pacote", direction: "out" },
        ],
      },
    );
    assert.deepEqual(decided, [
      { lineId: "a", step: "entry", entryId: "en" },
      { lineId: "c", step: "transfer", otherLineId: "x" },
      { lineId: "d", step: "rule", ruleId: "long" },
    ]);
  });

  it("leaves a possible repetition, and what no step reads, to the AI and a person", () => {
    const decided = decideLines(
      [{ ...line("a", "2026-11-04", 250_000, "ALVARA"), repeatOf: "z" }, line("b", "2026-11-04", 1_000, "PIX")],
      none,
    );
    assert.deepEqual(decided, []);
  });

  it("takes the steps in their order: a share before the words, the words before a bill", () => {
    const decided = decideLines([line("a", "2026-11-04", 100_000, "ALVARA JUDICIAL")], {
      ...none,
      bills: [{ id: "b", direction: "receive", restCents: 100_000, dueOn: "2026-11-04" }],
    });
    assert.deepEqual(decided, [{ lineId: "a", step: "client_money" }]);
  });
});
