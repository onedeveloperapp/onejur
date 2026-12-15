/**
 * The conciliation of a firm's bank statement (docs/PLANO.md 4.8 and F10; parity FI-014 to FI-019, FI-025, FI-060):
 * money as whole cents, never a float; a statement in OFX read as the bank wrote it; the key that tells a line apart;
 * the credits that are a client's money, set apart by rule before any model; a memo as the model may read it; a PDF's
 * reading kept only when it adds up; and the rule `conciliacao-v1`, which decides each line of a statement over what the
 * books already hold, in a fixed order, with its tolerances given as data. OneJur records, reads, calculates and warns:
 * it never pays, charges or holds anybody's money, and nothing here moves any. Pure: no I/O, no clock of its own.
 */
import { maskIdentifiers } from "./modelo-de-documento.ts";

/** The rule's version, stored with every line it decided (fin.statement_lines.decided_rule). */
export const CONCILIACAO_RULE = "conciliacao-v1";

// ---------- Money ----------

/** A value written as a person or a bank writes it ("1.234,56", "-1234.56", "R$ 10,00") as whole cents, or null. */
export function parseCents(text: string): number | null {
  const raw = String(text ?? "")
    .replace(/R\$|\s| /gu, "")
    .trim();
  if (!raw) return null;
  const negative = /^-|^\(.*\)$|-$/u.test(raw);
  const body = raw.replace(/^[-+(]|[)-]$/gu, "");
  if (!/^[0-9.,]+$/u.test(body)) return null;
  // The last separator followed by one or two digits is the decimal one; every other separator groups thousands.
  const last = Math.max(body.lastIndexOf(","), body.lastIndexOf("."));
  let whole = body;
  let fraction = "";
  if (last >= 0 && /^[0-9]{1,2}$/u.test(body.slice(last + 1))) {
    whole = body.slice(0, last);
    fraction = body.slice(last + 1);
  }
  // Thousands are grouped by three: "12,3" is no value, and never guessed into one.
  const groups = whole.split(/[.,]/u);
  if (
    groups.length > 1 &&
    (!/^[0-9]{1,3}$/u.test(groups[0] ?? "") || groups.slice(1).some((group) => !/^[0-9]{3}$/u.test(group)))
  ) {
    return null;
  }
  whole = groups.join("");
  if (!/^[0-9]*$/u.test(whole) || (whole === "" && fraction === "")) return null;
  const cents = Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Whole cents as a person reads them: "R$ 1.234,56", "-R$ 10,00". */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/gu, ".");
  return `${sign}R$ ${whole},${String(abs % 100).padStart(2, "0")}`;
}

// ---------- OFX ----------

export interface OfxLine {
  /** The bank's own id of the line (FITID), when it gives one. */
  bankId: string | null;
  /** The day it was posted, as YYYY-MM-DD. */
  postedOn: string;
  /** Signed whole cents: a credit is positive, a debit negative. */
  cents: number;
  /** What the bank wrote of it (MEMO, else NAME), in one line. */
  memo: string;
}

export interface OfxStatement {
  kind: "bank" | "card";
  /** The account as the bank names it (its bank code and account number), for the person to tell it apart. */
  account: { bank: string | null; number: string | null };
  startsOn: string | null;
  endsOn: string | null;
  /** The balance the bank says the account had, and on which day. */
  balance: { cents: number; on: string } | null;
  lines: OfxLine[];
}

export type OfxRead = { ok: true; statement: OfxStatement } | { ok: false; code: "not_ofx" | "no_lines" };

/** An OFX day ("20261103", "20261103120000[-3:BRT]") as YYYY-MM-DD, or null. */
export function ofxDay(value: string | null | undefined): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})/u.exec(String(value ?? "").trim());
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1) return null;
  return `${year}-${month}-${day}`;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, "&");
}

/** The value of a tag in an OFX block, closed (XML, OFX 2) or not (SGML, OFX 1): up to the next tag or line. */
function tag(block: string, name: string): string | null {
  const match = new RegExp(`<${name}>([^<\\r\\n]*)`, "iu").exec(block);
  if (!match) return null;
  const value = (match[1] ?? "").trim();
  return value === "" ? null : decodeEntities(value);
}

function blocks(text: string, name: string): string[] {
  const out: string[] = [];
  const opener = new RegExp(`<${name}>`, "giu");
  const upper = text.toUpperCase();
  let found: RegExpExecArray | null;
  while ((found = opener.exec(text))) {
    const start = found.index + found[0].length;
    const close = upper.indexOf(`</${name.toUpperCase()}>`, start);
    const next = upper.indexOf(`<${name.toUpperCase()}>`, start);
    // SGML may leave a block unclosed: it then ends where the next one starts.
    const end = close >= 0 && (next < 0 || close < next) ? close : next >= 0 ? next : text.length;
    out.push(text.slice(start, end));
  }
  return out;
}

/**
 * Reads an OFX file as text (decoded by the browser before it gets here), bank or card. Every line with a day and a
 * value is kept, as the bank wrote it; a line without either is left out and never guessed.
 */
export function readOfx(text: string): OfxRead {
  const source = String(text ?? "");
  if (!/<OFX>/iu.test(source) || !/<STMTTRN>/iu.test(source)) {
    return /<OFX>/iu.test(source) ? { ok: false, code: "no_lines" } : { ok: false, code: "not_ofx" };
  }
  const card = /<CCSTMTRS>/iu.test(source);
  const from = blocks(source, card ? "CCACCTFROM" : "BANKACCTFROM")[0] ?? "";
  const list = blocks(source, "BANKTRANLIST")[0] ?? source;
  const lines: OfxLine[] = [];
  for (const block of blocks(list, "STMTTRN")) {
    const postedOn = ofxDay(tag(block, "DTPOSTED"));
    const cents = parseCents(tag(block, "TRNAMT") ?? "");
    if (!postedOn || cents === null || cents === 0) continue;
    const memo = [tag(block, "MEMO"), tag(block, "NAME")].filter(Boolean).join(" · ") || tag(block, "TRNTYPE") || "";
    lines.push({ bankId: tag(block, "FITID"), postedOn, cents, memo: memo.replace(/\s+/gu, " ").slice(0, 300) });
  }
  if (lines.length === 0) return { ok: false, code: "no_lines" };
  const ledger = blocks(source, "LEDGERBAL")[0] ?? "";
  const balanceCents = parseCents(tag(ledger, "BALAMT") ?? "");
  const balanceOn = ofxDay(tag(ledger, "DTASOF"));
  return {
    ok: true,
    statement: {
      kind: card ? "card" : "bank",
      account: { bank: tag(from, "BANKID"), number: tag(from, "ACCTID") },
      startsOn: ofxDay(tag(list, "DTSTART")),
      endsOn: ofxDay(tag(list, "DTEND")),
      balance: balanceCents !== null && balanceOn ? { cents: balanceCents, on: balanceOn } : null,
      lines,
    },
  };
}

// ---------- A line's key, its words, a client's money ----------

/** A memo as the rules compare it: no accent, no case, single spaces. */
export function plainMemo(memo: string): string {
  return String(memo ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * What tells a line of an account apart when the bank gives no id of its own, and what a line with another id but the
 * same day, value and memo is compared by (a possible repetition, kept and said, never dropped).
 */
export function lineKey(line: Pick<OfxLine, "postedOn" | "cents" | "memo">): string {
  return `${line.postedOn}|${line.cents}|${memoWords(line.memo)}`;
}

/**
 * Each line's two keys as the books keep them (fin.statement_lines.line_key): `base`, its day, value and memo's words
 * (at most 260 letters), which a possible repetition shares; and `key`, the base and the line's own identity, the
 * bank's id when it gives one, else how many times the base came before it among the lines with none. The same file
 * twice gives the same keys; two equal payments in one file are two lines, never one dropped in silence.
 */
export function lineKeys(lines: readonly OfxLine[]): { base: string; key: string }[] {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const base = lineKey(line).slice(0, 260);
    if (line.bankId) return { base, key: `${base}|id:${line.bankId.slice(0, 120)}` };
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { base, key: `${base}|#${count}` };
  });
}

/** A memo as words: what the rules of a client's money and a firm's rules read, punctuation taken out. */
export function memoWords(memo: string): string {
  return plainMemo(memo)
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();
}

/**
 * The words of a credit that is a client's money, never the firm's revenue: a court's release (alvará), a withdrawal of
 * a judicial deposit (levantamento), a judicial deposit, a payment order of the courts (RPV, precatório). The one copy:
 * the setting `finance_lines.client_money_words` may only replace it as data, and SQL keeps no mirror of it.
 */
export const CLIENT_MONEY_WORDS: readonly string[] = [
  "alvara",
  "levantamento",
  "deposito judicial",
  "dep judicial",
  "judicial",
  "requisicao de pequeno valor",
  "rpv",
  "precatorio",
];

/** A credit whose memo holds one of the words, whole: read by rule before any model, so it is never taken for revenue. */
export function isClientMoney(
  line: Pick<OfxLine, "cents" | "memo">,
  words: readonly string[] = CLIENT_MONEY_WORDS,
): boolean {
  if (line.cents <= 0) return false;
  const text = ` ${memoWords(line.memo)} `;
  return words.some((word) => {
    const wanted = memoWords(word);
    return wanted.length > 0 && text.includes(` ${wanted} `);
  });
}

/**
 * A memo as the model reads it: an e-mail, a CPF, a CEP and a telephone taken out (`maskIdentifiers`), a CNPJ, and any
 * other run of six digits or more (an account's, an agency's or a document's number), which says nothing of what the
 * line is.
 */
export function maskMemo(memo: string): string {
  return maskIdentifiers(memo)
    .replace(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/gu, "[CNPJ]")
    .replace(/\d[\d./-]{4,}\d/gu, (run) => (run.replace(/\D/gu, "").length >= 6 ? "[número]" : run));
}

// ---------- A statement in PDF, read by the AI ----------

/** The most lines one PDF gives: a month of a busy account is far fewer. */
export const MAX_PDF_LINES = 600;

export type StatementPdfRead =
  | {
      ok: true;
      kind: "bank" | "card";
      startsOn: string | null;
      endsOn: string | null;
      /** A statement's closing balance on its last day; a card bill says none (its total is no balance). */
      balance: { cents: number; on: string } | null;
      lines: OfxLine[];
      note: string;
    }
  | {
      ok: false;
      code: "not_statement" | "no_lines" | "no_balances" | "too_many" | "unbalanced";
      differenceCents?: number;
    };

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, most) : "";
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && Math.abs(value) < 10_000_000_000_000 ? value : null;

function dayOf(value: unknown): string | null {
  const day = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return null;
  const date = new Date(`${day}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day && day >= "2000-01-01" ? day : null;
}

/**
 * The answer of the reading of a statement or a card bill in PDF (task `financeiro.extrato.pdf`), kept only when it adds
 * up to what the document prints: a statement's opening balance plus its lines is its closing balance, and a card bill's
 * lines, their sign turned, are its total. One cent off, a line read in part, no balances or more than 600 lines, and
 * nothing goes: a line misread is never entered in the books.
 */
export function readStatementPdfOutput(raw: unknown): StatementPdfRead {
  const answer = record(raw);
  const kind = answer.tipo === "extrato" ? "bank" : answer.tipo === "fatura" ? "card" : null;
  if (!kind) return { ok: false, code: "not_statement" };
  const raws = Array.isArray(answer.linhas) ? (answer.linhas as unknown[]) : [];
  if (raws.length > MAX_PDF_LINES) return { ok: false, code: "too_many" };
  const lines: OfxLine[] = [];
  for (const item of raws) {
    const row = record(item);
    const postedOn = dayOf(row.data);
    const cents = whole(row.valor_centavos);
    const memo = text(row.descricao, 200);
    // A line not read whole fails the reading: the sum would hold a line that cannot go in.
    if (!postedOn || cents === null || cents === 0 || !memo) return { ok: false, code: "unbalanced" };
    lines.push({ bankId: null, postedOn, cents, memo });
  }
  if (lines.length === 0) return { ok: false, code: "no_lines" };
  const opening = whole(answer.saldo_inicial_centavos);
  const closing = whole(answer.saldo_final_centavos);
  if (answer.tem_saldos !== true || closing === null || (kind === "bank" && opening === null)) {
    return { ok: false, code: "no_balances" };
  }
  const sum = lines.reduce((acc, line) => acc + line.cents, 0);
  const difference = kind === "bank" ? (opening as number) + sum - closing : -sum - closing;
  if (difference !== 0) return { ok: false, code: "unbalanced", differenceCents: difference };
  const days = lines.map((line) => line.postedOn).sort();
  const startsOn = dayOf(answer.inicio) ?? days[0] ?? null;
  const endsOn = dayOf(answer.fim) ?? days[days.length - 1] ?? null;
  return {
    ok: true,
    kind,
    startsOn,
    endsOn,
    balance: kind === "bank" && endsOn ? { cents: closing, on: endsOn } : null,
    lines,
    note: text(answer.observacoes, 300)
      .replace(/\s*[–—]\s*/gu, ", ")
      .replace(/!/gu, "."),
  };
}

// ---------- The rule: conciliacao-v1 ----------

/** The tolerances of the rule, data of the platform (ref.settings, key `finance_lines`), never constants in a decision. */
export interface ConciliacaoKnobs {
  /** How many days apart a line and an entry written by hand may be to be the same money. */
  matchDays: number;
  /** How many days apart the two legs of a transfer between the firm's accounts may be. */
  transferDays: number;
  /** A bill is paid by a line from this many days before its due day... */
  billDaysBefore: number;
  /** ...to this many after it. */
  billDaysAfter: number;
  /** After the due day, a line up to this share above what is owed (fine and interest). */
  billExtraPercent: number;
  /** Up to the due day, a line up to this share below what is owed (a discount). */
  billDiscountPercent: number;
  /** An expected alvará is one ordered at most this many days before the line. */
  releaseDays: number;
  /** A credit fits an alvará from its ordered value up to this share above it (the deposit's correction). */
  releaseBandPercent: number;
  /** The words of a client's money. */
  clientMoneyWords: readonly string[];
}

export const CONCILIACAO_KNOBS: ConciliacaoKnobs = {
  matchDays: 5,
  transferDays: 2,
  billDaysBefore: 30,
  billDaysAfter: 60,
  billExtraPercent: 20,
  billDiscountPercent: 10,
  releaseDays: 180,
  releaseBandPercent: 25,
  clientMoneyWords: CLIENT_MONEY_WORDS,
};

const KNOB_KEYS: Record<Exclude<keyof ConciliacaoKnobs, "clientMoneyWords">, [string, number, number]> = {
  matchDays: ["match_days", 0, 60],
  transferDays: ["transfer_days", 0, 30],
  billDaysBefore: ["bill_days_before", 0, 365],
  billDaysAfter: ["bill_days_after", 0, 365],
  billExtraPercent: ["bill_extra_percent", 0, 100],
  billDiscountPercent: ["bill_discount_percent", 0, 100],
  releaseDays: ["release_days", 1, 3650],
  releaseBandPercent: ["release_band_percent", 0, 100],
};

/** The rule's tolerances from the setting's object, each number within its range, else the rule's own. */
export function conciliacaoKnobs(raw: unknown): ConciliacaoKnobs {
  const given = record(raw);
  const knobs: ConciliacaoKnobs = { ...CONCILIACAO_KNOBS };
  for (const [name, [key, min, max]] of Object.entries(KNOB_KEYS) as [
    keyof typeof KNOB_KEYS,
    [string, number, number],
  ][]) {
    const value = given[key];
    if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max) knobs[name] = value;
  }
  const words = given.client_money_words;
  if (Array.isArray(words)) {
    const kept = words.filter((word): word is string => typeof word === "string" && memoWords(word).length > 0);
    if (kept.length > 0) knobs.clientMoneyWords = kept;
  }
  return knobs;
}

/** A line of a statement that waits, as the rule reads it. */
export interface PendingLine {
  id: string;
  accountId: string;
  postedOn: string;
  cents: number;
  memo: string;
  /** A possible repetition of a line the bank already sent: it waits for a person, never decided by the rule. */
  repeatOf?: string | null;
}

/** A client's part owed (fin.shares, status owed), with who it is owed to. */
export interface ShareCandidate {
  id: string;
  payableCents: number;
  dueOn: string | null;
  /** The client's CPF, eleven digits. */
  cpf: string | null;
  name: string | null;
}

/** An alvará the firm expects (a fact of a lawsuit, nothing received yet). */
export interface ReleaseCandidate {
  factId: string;
  /** The day the court ordered it, as YYYY-MM-DD. */
  orderedOn: string;
  /** What the court ordered, when the fact says it. */
  orderedCents: number | null;
  /** The lawsuit's number, twenty digits. */
  cnj: string | null;
}

/** An open bill: what is still owed of it and when it falls due. */
export interface BillCandidate {
  id: string;
  direction: "pay" | "receive";
  /** What is still owed: its value less what was paid. */
  restCents: number;
  dueOn: string;
}

/** An entry written by hand that no line shows yet. */
export interface EntryCandidate {
  id: string;
  accountId: string;
  cents: number;
  occurredOn: string;
}

/** A rule of the firm: the words a memo holds and the way of the money. */
export interface RuleCandidate {
  id: string;
  words: string;
  direction: "in" | "out";
}

export interface ConciliacaoCandidates {
  shares: readonly ShareCandidate[];
  releases: readonly ReleaseCandidate[];
  bills: readonly BillCandidate[];
  entries: readonly EntryCandidate[];
  /** The firm's other pending lines, of any statement, where the other leg of a transfer may be. */
  lines: readonly PendingLine[];
  rules: readonly RuleCandidate[];
}

export type ConciliacaoStep = "share" | "release" | "client_money" | "bill" | "entry" | "transfer" | "rule";

export type ConciliacaoDecision =
  | { lineId: string; step: "share"; shareId: string }
  | { lineId: string; step: "release"; factId: string }
  | { lineId: string; step: "client_money" }
  | { lineId: string; step: "bill"; billId: string; baseCents: number; extraCents: number; discountCents: number }
  | { lineId: string; step: "entry"; entryId: string }
  | { lineId: string; step: "transfer"; otherLineId: string }
  | { lineId: string; step: "rule"; ruleId: string };

/** The rule's name with its step, as fin.statement_lines.decided_rule keeps it ("conciliacao-v1:bill"). */
export const decidedRule = (step: ConciliacaoStep): string => `${CONCILIACAO_RULE}:${step}`;

const dayNumber = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const apart = (a: string, b: string): number => Math.abs(dayNumber(a) - dayNumber(b));
const digitsOf = (value: string): string => value.replace(/\D/gu, "");

/** The share a debit passes on: the same value, the memo carrying the middle six digits of the CPF or the name's ends. */
function shareFor(line: PendingLine, shares: readonly ShareCandidate[], used: Set<string>): ShareCandidate | null {
  if (line.cents >= 0) return null;
  const words = ` ${memoWords(line.memo)} `;
  const digits = digitsOf(line.memo);
  const fitting = shares.filter((share) => {
    if (used.has(share.id) || share.payableCents !== -line.cents) return false;
    if (share.cpf && /^\d{11}$/u.test(share.cpf) && digits.includes(share.cpf.slice(3, 9))) return true;
    const name = memoWords(share.name ?? "")
      .split(" ")
      .filter(Boolean);
    if (name.length < 2) return false;
    return words.includes(` ${name[0]} `) && words.includes(` ${name[name.length - 1]} `);
  });
  fitting.sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.id.localeCompare(b.id));
  return fitting[0] ?? null;
}

/**
 * The expected alvará a client's money is: the lawsuit's number in the memo (the oldest of that lawsuit), else the only
 * one whose ordered value the credit fits, up to the band above it. None when two fit, or none does (FI-A10: what does
 * not match goes to a person, never guessed).
 */
function releaseFor(
  line: PendingLine,
  releases: readonly ReleaseCandidate[],
  knobs: ConciliacaoKnobs,
  used: Set<string>,
): ReleaseCandidate | null {
  const posted = dayNumber(line.postedOn);
  const open = releases.filter((release) => {
    if (used.has(release.factId)) return false;
    const ordered = dayNumber(release.orderedOn);
    return ordered <= posted && ordered >= posted - knobs.releaseDays;
  });
  const digits = digitsOf(line.memo);
  if (digits.length >= 20) {
    const byNumber = open
      .filter((release) => release.cnj && /^\d{20}$/u.test(release.cnj) && digits.includes(release.cnj))
      .sort((a, b) => a.orderedOn.localeCompare(b.orderedOn) || a.factId.localeCompare(b.factId));
    if (byNumber[0]) return byNumber[0];
  }
  const fitting = open.filter(
    (release) =>
      release.orderedCents !== null &&
      release.orderedCents > 0 &&
      line.cents >= release.orderedCents &&
      line.cents * 100 <= release.orderedCents * (100 + knobs.releaseBandPercent),
  );
  return fitting.length === 1 ? (fitting[0] ?? null) : null;
}

/**
 * The open bill a line pays or receives (FI-025): of its way, within the days around its due day; the same value, or
 * more after the due day up to the extra share (fine and interest), or a little less up to it within the discount share.
 * The exact value first, then the nearest due day. A part paid by the statement is left to a person (FI-A12).
 */
function billFor(
  line: PendingLine,
  bills: readonly BillCandidate[],
  knobs: ConciliacaoKnobs,
  used: Set<string>,
): { bill: BillCandidate; baseCents: number; extraCents: number; discountCents: number } | null {
  const amount = Math.abs(line.cents);
  const direction = line.cents > 0 ? "receive" : "pay";
  const posted = dayNumber(line.postedOn);
  const fitting = bills.filter((bill) => {
    if (used.has(bill.id) || bill.direction !== direction || bill.restCents <= 0) return false;
    const due = dayNumber(bill.dueOn);
    if (posted < due - knobs.billDaysBefore || posted > due + knobs.billDaysAfter) return false;
    if (amount === bill.restCents) return true;
    if (posted > due && amount > bill.restCents) return amount * 100 <= bill.restCents * (100 + knobs.billExtraPercent);
    if (posted <= due && amount < bill.restCents) {
      return amount * 100 >= bill.restCents * (100 - knobs.billDiscountPercent);
    }
    return false;
  });
  fitting.sort(
    (a, b) =>
      Number(b.restCents === amount) - Number(a.restCents === amount) ||
      Math.abs(posted - dayNumber(a.dueOn)) - Math.abs(posted - dayNumber(b.dueOn)) ||
      a.dueOn.localeCompare(b.dueOn) ||
      a.id.localeCompare(b.id),
  );
  const bill = fitting[0];
  if (!bill) return null;
  if (amount >= bill.restCents)
    return { bill, baseCents: bill.restCents, extraCents: amount - bill.restCents, discountCents: 0 };
  return { bill, baseCents: amount, extraCents: 0, discountCents: bill.restCents - amount };
}

/** A firm's rule that answers for a line: its words whole in the memo, the money going its way, the longest first. */
function ruleFor(line: PendingLine, rules: readonly RuleCandidate[]): RuleCandidate | null {
  const memo = ` ${memoWords(line.memo)} `;
  const way = line.cents > 0 ? "in" : "out";
  const fitting = rules.filter((rule) => {
    const words = memoWords(rule.words);
    return rule.direction === way && words.length >= 3 && memo.includes(` ${words} `);
  });
  fitting.sort((a, b) => memoWords(b.words).length - memoWords(a.words).length || a.id.localeCompare(b.id));
  return fitting[0] ?? null;
}

/**
 * conciliacao-v1: what the rule decides of each pending line of a statement, in this order (FI-017):
 *   1. share         a debit that is a client's part owed, passed on (FI-060);
 *   2. release       a credit that is a client's money by the words and the money of an expected alvará (FI-060);
 *      client_money  a credit that is a client's money by the words, no alvará matched: never revenue;
 *   3. bill          an open bill the line pays or receives (FI-025);
 *   4. entry         an entry written by hand within the match days, joined, never counted twice;
 *   5. transfer      the other leg of a transfer between the firm's accounts within the transfer days;
 *   6. rule          a rule of the firm, the longest words first.
 * What is left waits for the AI and then a person, and so does a possible repetition of a line the bank already sent.
 * Each candidate serves one line only; the lines go by their day, so the earliest line takes a candidate first.
 */
export function decideLines(
  lines: readonly PendingLine[],
  candidates: ConciliacaoCandidates,
  knobs: ConciliacaoKnobs = CONCILIACAO_KNOBS,
): ConciliacaoDecision[] {
  const decisions: ConciliacaoDecision[] = [];
  const usedShares = new Set<string>();
  const usedReleases = new Set<string>();
  const usedBills = new Set<string>();
  const usedEntries = new Set<string>();
  const decidedLines = new Set<string>();
  const ordered = [...lines].sort((a, b) => a.postedOn.localeCompare(b.postedOn) || a.id.localeCompare(b.id));
  const others = new Map<string, PendingLine>();
  for (const line of [...candidates.lines, ...ordered]) others.set(line.id, line);

  for (const line of ordered) {
    if (decidedLines.has(line.id) || line.repeatOf || line.cents === 0) continue;

    const share = shareFor(line, candidates.shares, usedShares);
    if (share) {
      usedShares.add(share.id);
      decidedLines.add(line.id);
      decisions.push({ lineId: line.id, step: "share", shareId: share.id });
      continue;
    }

    if (isClientMoney(line, knobs.clientMoneyWords)) {
      const release = releaseFor(line, candidates.releases, knobs, usedReleases);
      decidedLines.add(line.id);
      if (release) {
        usedReleases.add(release.factId);
        decisions.push({ lineId: line.id, step: "release", factId: release.factId });
      } else {
        decisions.push({ lineId: line.id, step: "client_money" });
      }
      continue;
    }

    const bill = billFor(line, candidates.bills, knobs, usedBills);
    if (bill) {
      usedBills.add(bill.bill.id);
      decidedLines.add(line.id);
      decisions.push({
        lineId: line.id,
        step: "bill",
        billId: bill.bill.id,
        baseCents: bill.baseCents,
        extraCents: bill.extraCents,
        discountCents: bill.discountCents,
      });
      continue;
    }

    const entry = candidates.entries
      .filter(
        (one) =>
          !usedEntries.has(one.id) &&
          one.accountId === line.accountId &&
          one.cents === line.cents &&
          apart(one.occurredOn, line.postedOn) <= knobs.matchDays,
      )
      .sort(
        (a, b) =>
          apart(a.occurredOn, line.postedOn) - apart(b.occurredOn, line.postedOn) ||
          a.occurredOn.localeCompare(b.occurredOn) ||
          a.id.localeCompare(b.id),
      )[0];
    if (entry) {
      usedEntries.add(entry.id);
      decidedLines.add(line.id);
      decisions.push({ lineId: line.id, step: "entry", entryId: entry.id });
      continue;
    }

    const other = [...others.values()]
      .filter(
        (one) =>
          one.id !== line.id &&
          !decidedLines.has(one.id) &&
          !one.repeatOf &&
          one.accountId !== line.accountId &&
          one.cents === -line.cents &&
          apart(one.postedOn, line.postedOn) <= knobs.transferDays,
      )
      .sort(
        (a, b) =>
          apart(a.postedOn, line.postedOn) - apart(b.postedOn, line.postedOn) ||
          a.postedOn.localeCompare(b.postedOn) ||
          a.id.localeCompare(b.id),
      )[0];
    if (other) {
      decidedLines.add(line.id);
      decidedLines.add(other.id);
      decisions.push({ lineId: line.id, step: "transfer", otherLineId: other.id });
      continue;
    }

    const rule = ruleFor(line, candidates.rules);
    if (rule) {
      decidedLines.add(line.id);
      decisions.push({ lineId: line.id, step: "rule", ruleId: rule.id });
    }
  }
  return decisions;
}
