// The words of the papers a client gets (docs/PLANO.md F10; FI-033, FI-063), carried from the old platform's
// receipts.ts and money-statement.ts: the receipt of what the firm received of a bill of a case, with the value in
// words, and the statement of account of a client's part of the money a court released. Pure. Both are the firm's
// documents and never name the platform; their words wait for the curator's review (D21, FI-A17).
import type { PaperBlock } from "@onejur/documents/letterhead";

const UNITS = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];
const SCALES: readonly [string, string][] = [
  ["", ""],
  ["mil", "mil"],
  ["milhão", "milhões"],
  ["bilhão", "bilhões"],
];

/** 1 to 999 in words. */
function belowThousand(value: number): string {
  if (value === 100) return "cem";
  const parts: string[] = [];
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  if (hundreds) parts.push(HUNDREDS[hundreds]!);
  if (rest) {
    if (rest < 20) parts.push(UNITS[rest]!);
    else {
      const tens = Math.floor(rest / 10);
      const units = rest % 10;
      parts.push(units ? `${TENS[tens]} e ${UNITS[units]}` : TENS[tens]!);
    }
  }
  return parts.join(" e ");
}

/**
 * A whole number in words, as a check writes it: "mil e quinhentos", "mil duzentos e cinquenta", "um milhão e
 * quinhentos mil". The last group is joined by "e" when it is below a hundred or a round hundred.
 */
export function numberInWords(whole: number): string {
  let value = Math.floor(Math.abs(whole));
  if (value === 0) return UNITS[0]!;
  const groups: { value: number; scale: number }[] = [];
  for (let scale = 0; value > 0 && scale < SCALES.length; scale += 1) {
    groups.push({ value: value % 1000, scale });
    value = Math.floor(value / 1000);
  }
  const named = groups
    .filter((group) => group.value > 0)
    .reverse()
    .map((group) => {
      if (group.scale === 0) return { group, words: belowThousand(group.value) };
      if (group.scale === 1) return { group, words: group.value === 1 ? "mil" : `${belowThousand(group.value)} mil` };
      const [one, many] = SCALES[group.scale]!;
      return { group, words: `${belowThousand(group.value)} ${group.value === 1 ? one : many}` };
    });
  return named
    .map((part, index) => {
      if (index === 0) return part.words;
      const last = index === named.length - 1;
      const joined = last && (part.group.value < 100 || part.group.value % 100 === 0);
      return `${joined ? " e " : " "}${part.words}`;
    })
    .join("");
}

/** An amount of money in words: "mil e quinhentos reais", "um real e cinquenta centavos", "um milhão de reais". */
export function moneyInWords(cents: number): string {
  const total = Math.round(Math.abs(cents));
  const reais = Math.floor(total / 100);
  const centavos = total % 100;
  const parts: string[] = [];
  if (reais > 0) {
    const round = reais >= 1_000_000 && reais % 1_000_000 === 0;
    parts.push(reais === 1 ? "um real" : `${numberInWords(reais)} ${round ? "de reais" : "reais"}`);
  }
  if (centavos > 0) parts.push(centavos === 1 ? "um centavo" : `${belowThousand(centavos)} centavos`);
  return parts.length > 0 ? parts.join(" e ") : "zero real";
}

const moneyText = (cents: number): string =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s/gu, " ");

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "15 de dezembro de 2026" of a day, YYYY-MM-DD. */
export function longDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} de ${MONTHS[(month ?? 1) - 1]} de ${year}`;
}

/** "15/12/2026" of a day, YYYY-MM-DD. */
export const shortDay = (iso: string | null): string => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

/** A CPF or a CNPJ, by its digits, written as people write it; anything else is none. */
export function documentText(digits: string | null | undefined): string | null {
  const plain = (digits ?? "").replace(/\D/gu, "");
  if (plain.length === 11) return plain.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/u, "$1.$2.$3-$4");
  if (plain.length === 14) return plain.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/u, "$1.$2.$3/$4-$5");
  return null;
}

const cnjText = (digits: string | null): string | null =>
  digits && /^\d{20}$/u.test(digits)
    ? digits.replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/u, "$1-$2.$3.$4.$5.$6")
    : null;

/**
 * What a payment was for: the bill's own words when a person wrote them, else the code the books wrote of the bills
 * OneJur writes (`@<source>[:<what>]`, private.finance_payment_made).
 */
const ABOUT: Record<string, string> = {
  "@fees:entrada": "entrada dos honorários",
  "@fees:parcela": "parcela dos honorários",
  "@fees:mensalidade": "mensalidade dos honorários",
  "@fees": "honorários contratuais",
  "@success": "honorários de êxito",
  "@act:hearing": "honorários por audiência realizada",
  "@act:appeal": "honorários por recurso",
  "@act": "honorários por ato",
  "@cost": "reembolso de custos do processo",
};

export function aboutText(about: string): string {
  const plain = about.trim();
  if (plain.startsWith("@")) return ABOUT[plain] ?? ABOUT[plain.split(":")[0] ?? ""] ?? "serviços advocatícios";
  return plain.replace(/[.;:,]+$/u, "") || "serviços advocatícios";
}

/** The firm as a paper names it: its name and its document when on record. */
function firmLine(firm: string, document: string | null): string {
  const text = documentText(document);
  return text ? `${firm}, ${text.length > 14 ? "CNPJ" : "CPF"} nº ${text}` : firm;
}

/** What a receipt is written from (worker.fin_paper_target). */
export interface ReceiptFacts {
  firm: string;
  /** The firm's CNPJ, by its digits, from the firm's own data (never OneJur's billing, FI-A21); none when not on record. */
  firmDocument: string | null;
  payer: string;
  payerCpf: string | null;
  cents: number;
  /** The day the firm recorded the money as received, YYYY-MM-DD. */
  paidOn: string;
  about: string;
  caseNumber: number;
  /** The day it is issued, YYYY-MM-DD, in Brasília. */
  issuedOn: string;
}

/** The receipt's own words: its title and the blocks written on the firm's paper. */
export function receiptPaper(facts: ReceiptFacts): { title: string; blocks: PaperBlock[] } {
  const value = moneyText(facts.cents);
  const payerCpf = documentText(facts.payerCpf);
  const firm = firmLine(facts.firm, facts.firmDocument);
  return {
    title: `Recibo do caso nº ${facts.caseNumber}`,
    blocks: [
      { kind: "title", text: "RECIBO" },
      { kind: "paragraph", text: `Valor: ${value}` },
      { kind: "paragraph", text: `Recebido em: ${shortDay(facts.paidOn)}` },
      {
        kind: "paragraph",
        text:
          `${firm} recebeu de ${facts.payer}` +
          (payerCpf ? `, CPF nº ${payerCpf},` : "") +
          ` a quantia de ${value} (${moneyInWords(facts.cents)}), referente a ${aboutText(facts.about)}, ` +
          `do caso nº ${facts.caseNumber}.`,
      },
      {
        kind: "paragraph",
        text: "Pelo que dá plena quitação do valor acima, sem prejuízo de outros valores ainda devidos.",
      },
      { kind: "paragraph", text: `Emitido em ${longDay(facts.issuedOn)}.` },
      { kind: "signature", name: facts.firm, detail: documentText(facts.firmDocument) ?? "" },
    ],
  };
}

/** What a statement of account is written from (worker.fin_paper_target). */
export interface StatementFacts {
  firm: string;
  firmDocument: string | null;
  person: string;
  personCpf: string | null;
  minor: boolean;
  caseNumber: number;
  cnj: string | null;
  court: string | null;
  /** `firm`: the money fell in the firm's account and was passed on; `direct`: the court paid the client. */
  path: "firm" | "direct";
  releasedCents: number;
  releasedOn: string;
  grossCents: number;
  feesCents: number;
  feesPercent: number | null;
  costsCents: number;
  held: { reason: string; cents: number }[];
  payableCents: number;
  paidOn: string | null;
  account: { kind: "pix" | "conta"; ends: string } | null;
  issuedOn: string;
}

/** Why a part of the money was held, in the client's words. */
const HELD_WORDS: Record<string, string> = {
  no_clause: "honorários sem autorização assinada para retenção, em análise pelo escritório",
  cap_art50: "valor acima do limite dos honorários, em análise pelo escritório",
  minor: "parte de menor de idade, paga como o juiz determinar",
};

/** The statement of account's own words: its title and the blocks written on the firm's paper. */
export function statementPaper(facts: StatementFacts): { title: string; blocks: PaperBlock[] } {
  const firm = firmLine(facts.firm, facts.firmDocument);
  const personCpf = documentText(facts.personCpf);
  const lawsuit = cnjText(facts.cnj);
  const rows: string[] = [
    `Cliente: ${personCpf ? `${facts.person}, CPF nº ${personCpf}` : facts.person}`,
    ...(lawsuit ? [`Processo: ${facts.court ? `${lawsuit} (${facts.court})` : lawsuit}`] : []),
    `Valor liberado pelo juízo: ${moneyText(facts.releasedCents)} em ${shortDay(facts.releasedOn)}`,
    `Sua parte: ${moneyText(facts.grossCents)}`,
  ];
  if (facts.feesCents > 0) {
    rows.push(
      facts.feesPercent
        ? `Honorários retidos: ${moneyText(facts.feesCents)} (${String(facts.feesPercent).replace(".", ",")}% conforme o contrato de honorários)`
        : `Honorários retidos: ${moneyText(facts.feesCents)} (conforme o contrato de honorários)`,
    );
  }
  if (facts.costsCents > 0) rows.push(`Custos reembolsados ao escritório: ${moneyText(facts.costsCents)}`);
  for (const held of facts.held.filter((item) => item.cents > 0)) {
    rows.push(`Valor retido: ${moneyText(held.cents)}, ${HELD_WORDS[held.reason] ?? "em análise pelo escritório"}`);
  }
  const paid = facts.paidOn
    ? `${moneyText(facts.payableCents)} em ${shortDay(facts.paidOn)}`
    : moneyText(facts.payableCents);
  rows.push(facts.path === "direct" ? `Pago pelo juízo diretamente a você: ${paid}` : `Repassado a você: ${paid}`);
  if (facts.account && facts.path === "firm") {
    rows.push(
      facts.account.kind === "pix"
        ? `Conta de destino: Pix na chave do seu CPF, final ${facts.account.ends}`
        : `Conta de destino: conta final ${facts.account.ends}`,
    );
  }
  return {
    title: `Prestação de contas do caso nº ${facts.caseNumber}`,
    blocks: [
      { kind: "title", text: "PRESTAÇÃO DE CONTAS" },
      {
        kind: "paragraph",
        text: facts.minor
          ? `${firm} presta contas do valor que coube a ${facts.person}, menor de idade, no processo abaixo.`
          : `${firm} presta contas do valor que coube a ${facts.person} no processo abaixo.`,
      },
      ...rows.map((text): PaperBlock => ({ kind: "paragraph", text })),
      {
        kind: "paragraph",
        text: "O escritório nunca pede pagamento para liberar um valor. Se alguém pedir em nome do escritório, não pague e fale com o escritório pelos canais de sempre.",
      },
      { kind: "paragraph", text: `Emitido em ${longDay(facts.issuedOn)}.` },
      { kind: "signature", name: facts.firm, detail: documentText(facts.firmDocument) ?? "" },
    ],
  };
}
