// The test court's statement as a bank's OFX file (docs/PLANO.md F10; parity FI-087): what a bank would show of a test
// firm's test cases, for the books to import and OneJur to read (the alvarás coming in, the clients' parts going out,
// the bills open on their day). Every line has an id of its own, so importing it again adds nothing. Pure.

export interface TestStatement {
  firm: string;
  releases: { id: string; cents: number; on: string; cnj: string }[];
  transfers: { id: string; cents: number; on: string | null; name: string | null }[];
  bills: { id: string; direction: "pay" | "receive"; cents: number; on: string; counterparty: string | null }[];
}

interface Line {
  id: string;
  on: string;
  cents: number;
  memo: string;
}

const day = (iso: string) => iso.slice(0, 10).replace(/-/gu, "");
const amount = (cents: number) => (cents / 100).toFixed(2);
/** The memo as a bank writes it: plain letters, no marks a reader of OFX would trip on. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .replace(/[<>&]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toUpperCase()
    .slice(0, 120);

/** The lines of the statement, oldest first. */
export function testStatementLines(data: TestStatement, today: string): Line[] {
  const lines: Line[] = [
    ...data.releases.map((r) => ({ id: `ALV-${r.id}`, on: r.on, cents: r.cents, memo: `ALVARA JUDICIAL ${r.cnj}` })),
    ...data.transfers.map((s) => ({
      id: `PIX-${s.id}`,
      on: s.on && s.on <= today ? s.on : today,
      cents: -s.cents,
      memo: `PIX ENVIADO ${s.name ?? "CLIENTE"}`,
    })),
    ...data.bills.map((b) => ({
      id: `CTA-${b.id}`,
      on: b.on <= today ? b.on : today,
      cents: b.direction === "pay" ? -b.cents : b.cents,
      memo: `${b.direction === "pay" ? "PAGAMENTO" : "RECEBIMENTO"} ${b.counterparty ?? ""}`,
    })),
  ];
  return lines.filter((l) => l.cents !== 0).sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
}

/** The OFX file of the statement. */
export function testStatementOfx(data: TestStatement, today: string): string {
  const lines = testStatementLines(data, today);
  const start = lines[0]?.on ?? today;
  const transactions = lines
    .map(
      (l) =>
        `<STMTTRN><TRNTYPE>${l.cents > 0 ? "CREDIT" : "DEBIT"}<DTPOSTED>${day(l.on)}<TRNAMT>${amount(l.cents)}` +
        `<FITID>${l.id}<MEMO>${plain(l.memo)}</STMTTRN>`,
    )
    .join("\n");
  return [
    "OFXHEADER:100",
    "DATA:OFXSGML",
    "VERSION:102",
    "ENCODING:UTF-8",
    "",
    "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL",
    "<BANKACCTFROM><BANKID>999<ACCTID>TRIBUNAL-DE-TESTE<ACCTTYPE>CHECKING</BANKACCTFROM>",
    `<BANKTRANLIST><DTSTART>${day(start)}<DTEND>${day(today)}`,
    transactions,
    "</BANKTRANLIST>",
    "</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>",
    "",
  ].join("\n");
}
