/**
 * What OneJur read of a document a person sends to start a registration, as a form shows it for the person to
 * confirm (docs/PLANO.md 4.7, parity IA-064 to IA-066): a person (from an identity, a child's birth certificate
 * included, and a proof of address), the receipt of a filing (the lawsuit's number and the day) and the receipt of a
 * cost; and the firm's own data in a paper of it (parity ID-023). The reading decides nothing: what does not pass the form's own checks (a CPF whose digits do not check, a day
 * that is no day, a state that is no state) is left out here, for the person to write. The worker runs these over
 * the model's answer and keeps only what they return; the form shows each field as read until somebody writes over it.
 *
 * The legs of a trip read from a ticket are the passenger module's, and join with it (F13).
 */
import { isValidCnpj, isValidCpf, isValidPhoneBr, onlyDigits, UFS } from "@onejur/fields";
import { formatCnj, isValidCnj } from "@onejur/rules/cnj";
import {
  FINANCE_DOCUMENT_TASK,
  financeDocumentBriefing,
  financeDocumentContextOf,
  financeDocumentReadingOf,
  type FinanceDocumentRead,
} from "@onejur/rules/documento-financeiro";
import { INVOICE_TASK, invoiceReadingOf, type InvoiceRead } from "@onejur/rules/nota-fiscal";
import { ADMISSION_TASK, admissionReadingOf, type AdmissionRead } from "@onejur/rules/admissao";
import { PAYROLL_TASK, payrollReadingOf, type PayrollRead } from "@onejur/rules/folha";
import { POP_READING_TASK, popReadingOf, type PopReading } from "@onejur/rules/tarefa";

/** What a person may send to start a registration, each read by its task. */
export const READINGS = [
  "identity",
  "address_proof",
  "filing_receipt",
  "case_cost",
  "firm_paper",
  // A document of a bill or an entry of the books (F10, FI-010): asked only through the books (api.fin_read_document).
  "finance_document",
  // The invoice the firm issued for a fee received (F10, FI-073): asked only through the books (api.fin_invoice_read).
  "invoice",
  // The document of an admission (F11, TR-061): asked only through the team (api.team_admission_read).
  "admission",
  // The accountant's report of a month's payroll (F11, TR-065): asked only through the payroll (api.payroll_read).
  "payroll",
  // The firm's written procedure a new POP starts from (F11, TR-033): asked only through the POPs (api.pop_read).
  "pop",
] as const;
export type Reading = (typeof READINGS)[number];

/** The readings a Word document is read for, as its words (the others take a PDF or a photo only). */
export const WORD_READINGS: readonly Reading[] = ["firm_paper", "pop"];

export const DOCUMENT_READING_TASK = "caso.documento.leitura";
export const RECEIPT_READING_TASK = "caso.protocolo.leitura";
export const COST_READING_TASK = "caso.custo.leitura";
export const FIRM_PAPER_READING_TASK = "escritorio.documento.leitura";

export const READING_TASK: Record<Reading, string> = {
  identity: DOCUMENT_READING_TASK,
  address_proof: DOCUMENT_READING_TASK,
  filing_receipt: RECEIPT_READING_TASK,
  case_cost: COST_READING_TASK,
  firm_paper: FIRM_PAPER_READING_TASK,
  finance_document: FINANCE_DOCUMENT_TASK,
  invoice: INVOICE_TASK,
  admission: ADMISSION_TASK,
  payroll: PAYROLL_TASK,
  pop: POP_READING_TASK,
};

/** What the model is told the document was said to be, in its own language. */
export const READING_KIND_FOR_MODEL: Record<Reading, string> = {
  identity:
    "documento de identidade com foto (RG, CNH, passaporte ou outro documento oficial) ou certidão de nascimento de uma criança",
  address_proof: "comprovante de endereço (conta de água, luz, telefone, internet, banco ou contrato de aluguel)",
  filing_receipt: "recibo ou comprovante do protocolo de uma ação no sistema de um tribunal",
  case_cost:
    "comprovante de um custo do processo (guia de custas, recibo, nota fiscal, boleto ou comprovante de pagamento)",
  firm_paper:
    "documento do próprio escritório (papel timbrado, procuração, contrato de honorários, petição ou comprovante de endereço)",
  finance_document:
    "documento de uma conta a pagar ou a receber do escritório (boleto, conta de consumo, nota fiscal, recibo, guia, holerite) ou o comprovante de um pagamento",
  invoice: "nota fiscal de serviço (NFS-e) que o escritório emitiu de um honorário recebido",
  admission:
    "documento da admissão de uma pessoa no escritório (contrato de trabalho, de estágio, de prestação de serviço ou de associação, ou ficha de registro)",
  payroll: "relatório da folha de pagamento de um mês que o contador do escritório enviou",
  pop: "procedimento escrito do escritório (um checklist, um passo a passo ou um fluxo do que fazer quando algo acontece)",
};

/**
 * The briefing the model reads beside the file: only what the document was said to be and, of a paper of the firm,
 * the firm's name and, where the paper is a Word document, its text; of a document of the books, what the reading
 * kept of what it is for (its context: the way of the money and the chart's categories by number).
 */
export function readingBriefing(
  reading: Reading,
  firm: string | null = null,
  words: string | null = null,
  context: unknown = null,
): string {
  const said = `Tipo de documento que foi dito: ${READING_KIND_FOR_MODEL[reading]}.`;
  if (reading === "finance_document") return `${said}\n\n${financeDocumentBriefing(financeDocumentContextOf(context))}`;
  if (reading === "pop") {
    return words === null
      ? said
      : `${said}\n\nTexto do documento:\n<documento>\n${words.slice(0, 40_000)}\n</documento>`;
  }
  if (reading !== "firm_paper") return said;
  return [
    said,
    `Nome do escritório: ${text(firm, 160) || "não informado"}.`,
    ...(words === null ? [] : [`Texto do documento:\n<documento>\n${words.slice(0, 40_000)}\n</documento>`]),
  ].join("\n\n");
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const text = (value: unknown, most = 200): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, most) : "";

/** A day of the calendar (`YYYY-MM-DD`) from 1900 on and, with `notAfter`, not after it; else "". */
export function dayOf(value: unknown, notAfter: string | null): string {
  const day = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return "";
  if (day < "1900-01-01" || (notAfter && day > notAfter)) return "";
  return day;
}

/** The fields of a person a reading may write, in the order of the form. */
export const READ_PERSON_FIELDS = [
  "full_name",
  "cpf",
  "birth_date",
  "nationality",
  "postal_code",
  "street",
  "address_number",
  "complement",
  "district",
  "city",
  "uf",
] as const;
export type ReadPersonField = (typeof READ_PERSON_FIELDS)[number];

const ADDRESS_FIELDS: readonly ReadPersonField[] = [
  "postal_code",
  "street",
  "address_number",
  "complement",
  "district",
  "city",
  "uf",
];

/** A person as a form holds them, and which fields came from the document. */
export type ReadPerson = { values: Partial<Record<ReadPersonField, string>>; read: ReadPersonField[] };

/** What OneJur read of an identity or a proof of address. */
export type DocumentReading = {
  /** The file is the kind it was sent as. */
  matches: boolean;
  legible: boolean;
  /** What the file is, in OneJur's words ("RG", "conta de luz"). */
  identified: string;
  nameOnDocument: string;
  /** What the person should know of the document, in a sentence of OneJur's. */
  note: string;
  person: ReadPerson;
};

/** A note of the model as the rules of writing want it: no dash, no exclamation mark. */
const noteOf = (value: unknown): string =>
  text(value, 300)
    .replace(/\s*[–—]\s*/g, ", ")
    .replace(/!+/g, ".");

/**
 * The answer of `caso.documento.leitura`, read for a form. `today` bounds a birth date (a reading may take the day of
 * issue for it). A field that does not pass the form's checks is left out, never written as read; an address only
 * whole enough to be one (a CEP, the street, the city and the state) is read at all.
 */
export function documentReadingOf(raw: unknown, today: string): DocumentReading {
  const answer = record(raw);
  const data = record(answer.dados_lidos);
  const values: Partial<Record<ReadPersonField, string>> = {};
  const put = (field: ReadPersonField, value: string) => {
    if (value) values[field] = value;
  };

  const name = text(data.nome_completo);
  put("full_name", name.length >= 3 && /\p{L}/u.test(name) ? name : "");
  const cpf = onlyDigits(text(data.cpf, 20));
  put("cpf", cpf.length === 11 && isValidCpf(cpf) ? cpf : "");
  put("birth_date", dayOf(data.data_nascimento, today));
  const nationality = text(data.nacionalidade, 60).toLocaleLowerCase("pt-BR");
  put("nationality", /^\p{L}[\p{L} ]*$/u.test(nationality) ? nationality : "");

  const postal = onlyDigits(text(data.cep, 20));
  const street = text(data.logradouro);
  const city = text(data.cidade, 120);
  const uf = text(data.uf, 2).toUpperCase();
  if (postal.length === 8 && street && city && (UFS as readonly string[]).includes(uf)) {
    put("postal_code", postal);
    put("street", street);
    put("address_number", text(data.numero, 20));
    put("complement", text(data.complemento, 120));
    put("district", text(data.bairro, 120));
    put("city", city);
    put("uf", uf);
  }

  return {
    matches: answer.confere_tipo === "sim",
    legible: answer.legivel === true,
    identified: text(answer.tipo_identificado, 80),
    nameOnDocument: text(answer.nome_no_documento),
    note: noteOf(answer.observacoes),
    person: { values, read: READ_PERSON_FIELDS.filter((field) => field in values) },
  };
}

/** What OneJur read of a filing's receipt. */
export type ReceiptReading = {
  matches: boolean;
  legible: boolean;
  /** The lawsuit's number, written as the CNJ writes it, only when its check digits hold. */
  cnj: string;
  /** The number as it was read, when its check digits did not hold: said, never taken. */
  cnjRead: string;
  filedOn: string;
  court: string;
  system: string;
  unit: string;
  caseClass: string;
  note: string;
};

/** The answer of `caso.protocolo.leitura`, read for the receipt's form. A day still to come is no day of filing. */
export function receiptReadingOf(raw: unknown, today: string): ReceiptReading {
  const answer = record(raw);
  const number = text(answer.numero_processo, 40);
  const valid = isValidCnj(number);
  return {
    matches: answer.confere_tipo === "sim",
    legible: answer.legivel === true,
    cnj: valid ? (formatCnj(number) ?? "") : "",
    cnjRead: valid ? "" : number,
    filedOn: dayOf(answer.data_protocolo, today),
    court: text(answer.tribunal, 20).toUpperCase(),
    system: text(answer.sistema, 40),
    unit: text(answer.orgao, 200),
    caseClass: text(answer.classe, 200),
    note: noteOf(answer.observacoes),
  };
}

/** What OneJur read of a cost's receipt: only what passes the form's checks. */
export type CostReading = {
  /** It is the receipt of an expense, by the model's word. */
  isCost: boolean;
  legible: boolean;
  description: string;
  /** The value, in cents; 0 when nothing was read. */
  cents: number;
  /** The day it was paid (or issued), never one still to come. */
  spentOn: string;
  note: string;
};

/** The answer of `caso.custo.leitura`, read for the form of a cost. */
export function costReadingOf(raw: unknown, today: string): CostReading {
  const answer = record(raw);
  const cents = typeof answer.valor_centavos === "number" ? Math.trunc(answer.valor_centavos) : 0;
  const description = text(answer.descricao, 200);
  return {
    isCost: typeof answer.tipo === "string" && answer.tipo !== "outro",
    legible: answer.legivel === true,
    description: description.length >= 2 ? description : "",
    cents: cents > 0 && cents <= 999_999_999_999 ? cents : 0,
    spentOn: dayOf(answer.data, today),
    note: noteOf(answer.observacoes),
  };
}

/** The firm's own data a reading of one of its papers may write. */
export const READ_OFFICE_FIELDS = [
  "postal_code",
  "street",
  "address_number",
  "complement",
  "district",
  "city",
  "uf",
  "email",
  "phone",
  "society_uf",
  "society_number",
  "cnpj",
] as const;
export type ReadOfficeField = (typeof READ_OFFICE_FIELDS)[number];

/** What OneJur read of a paper of the firm (parity ID-023). */
export type FirmPaperReading = {
  /** The paper says something of the firm, by the model's word. */
  matches: boolean;
  legible: boolean;
  identified: string;
  note: string;
  office: Partial<Record<ReadOfficeField, string>>;
};

/**
 * The answer of `escritorio.documento.leitura`, read for the firm's record: only what passes the form's own checks.
 * The CEP, the e-mail, the telephone and the CNPJ are checked by rule; where the paper's own words are at hand (a Word
 * document), one that is not written there is left out, never taken. Without its CEP an address is kept for the form,
 * which then asks the CEP alone; the database fills only a whole one.
 */
export function firmPaperReadingOf(raw: unknown, words: string | null = null): FirmPaperReading {
  const answer = record(raw);
  const data = record(answer.dados_do_escritorio);
  const office: Partial<Record<ReadOfficeField, string>> = {};
  const put = (field: ReadOfficeField, value: string) => {
    if (value) office[field] = value;
  };
  const digitsOf = words === null ? null : onlyDigits(words);
  const wordsOf = words === null ? null : words.toLocaleLowerCase("pt-BR");
  const writtenDigits = (value: string) => digitsOf === null || digitsOf.includes(value);

  const street = text(data.logradouro, 160);
  const city = text(data.cidade, 80);
  const uf = text(data.uf, 2).toUpperCase();
  if (street.length >= 2 && city.length >= 2 && (UFS as readonly string[]).includes(uf)) {
    const postal = onlyDigits(text(data.cep, 20));
    const district = text(data.bairro, 80);
    put("postal_code", postal.length === 8 && writtenDigits(postal) ? postal : "");
    put("street", street);
    put("address_number", text(data.numero, 20));
    put("complement", text(data.complemento, 80));
    put("district", district.length >= 2 ? district : "");
    put("city", city);
    put("uf", uf);
  }
  const email = text(data.email, 160).toLowerCase();
  put("email", /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && (wordsOf?.includes(email) ?? true) ? email : "");
  const phone = onlyDigits(text(data.telefone, 30)).replace(/^55(?=\d{10,11}$)/, "");
  put("phone", isValidPhoneBr(phone) && writtenDigits(phone) ? phone : "");
  const societyUf = text(data.oab_sociedade_uf, 2).toUpperCase();
  const societyNumber = onlyDigits(text(data.oab_sociedade_numero, 20)).replace(/^0+/, "");
  if ((UFS as readonly string[]).includes(societyUf) && /^\d{1,10}$/.test(societyNumber)) {
    put("society_uf", societyUf);
    put("society_number", societyNumber);
  }
  const cnpj = onlyDigits(text(data.cnpj, 20));
  put("cnpj", isValidCnpj(cnpj) && writtenDigits(cnpj) ? cnpj : "");

  return {
    matches: answer.do_escritorio === "sim",
    legible: answer.legivel === true,
    identified: text(answer.tipo_identificado, 80),
    note: noteOf(answer.observacoes),
    office,
  };
}

/** The answer of a reading, read by its kind: what the worker keeps of it. */
export function readingOf(
  reading: Reading,
  raw: unknown,
  today: string,
  words: string | null = null,
  context: unknown = null,
):
  | DocumentReading
  | ReceiptReading
  | CostReading
  | FirmPaperReading
  | FinanceDocumentRead
  | InvoiceRead
  | AdmissionRead
  | PayrollRead
  | PopReading {
  if (reading === "finance_document") return financeDocumentReadingOf(raw, financeDocumentContextOf(context), today);
  if (reading === "invoice") return invoiceReadingOf(raw, today);
  if (reading === "admission") return admissionReadingOf(raw, today);
  if (reading === "payroll") return payrollReadingOf(raw);
  if (reading === "pop") return popReadingOf(raw);
  if (reading === "firm_paper") return firmPaperReadingOf(raw, words);
  if (reading === "filing_receipt") return receiptReadingOf(raw, today);
  if (reading === "case_cost") return costReadingOf(raw, today);
  return documentReadingOf(raw, today);
}

/**
 * What OneJur wrote in a person's record from a document of theirs: each field, with the document it came from and
 * the document's kind. Never a value. A field leaves the marks when a person writes it.
 */
export type ReadFields = Partial<Record<ReadPersonField, { document: string; kind: string }>>;

/** The marks as the database keeps them, read; anything else is no mark. */
export function readFieldsOf(raw: unknown): ReadFields {
  const marks: ReadFields = {};
  const all = record(raw);
  for (const field of READ_PERSON_FIELDS) {
    const mark = record(all[field]);
    if (typeof mark.document === "string" && typeof mark.kind === "string") {
      marks[field] = { document: mark.document, kind: mark.kind };
    }
  }
  return marks;
}

/** What was read, as a person says it: the name, the CPF, the birth date, the nationality, and the address as one. */
export const READ_ITEMS = ["full_name", "cpf", "birth_date", "nationality", "address"] as const;
export type ReadItem = (typeof READ_ITEMS)[number];

/** The items a record's marks name, in the order of the form. */
export function readItems(marks: ReadFields): ReadItem[] {
  return READ_ITEMS.filter((item) =>
    item === "address" ? ADDRESS_FIELDS.some((field) => marks[field]) : Boolean(marks[item]),
  );
}

/** The kinds of document OneJur reads a person's data from. */
export const DATA_KINDS: readonly Reading[] = ["identity", "address_proof"];
