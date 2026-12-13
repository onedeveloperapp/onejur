/**
 * A model of the library made from a document the firm already uses (parity IA-055, IA-056; the owner of ONE,
 * 2026-11-03: what needs no person, OneJur's AI does). Pure: no I/O, no clock.
 *
 * The document's text is read paragraph by paragraph (a Word document by the app, a PDF transcribed by the AI), and
 * the marking (the task `biblioteca.modelo.marcacao`) says what the document is, what it lacks, what only the firm
 * knows and which paragraphs change. Here its answer is read: a document that cannot be a model is refused with why;
 * the firm is asked its questions (two rounds at most); the changes are kept only when every one names paragraphs
 * that exist, in order and apart. The model is written from the paragraphs and the changes, so every paragraph the
 * marking did not name is the firm's own word for word. What still looks like the original case (a person the marking
 * listed, a CPF, a registration at the bar that is not the firm's) is pointed out, and OneJur saves the model by
 * itself only when nothing is left to look at (`saveGate`), as the firm lets it.
 */
import { isValidCnpj, isValidCpf } from "@onejur/fields";
import { isPieceDocument, unknownMarks, type ModelDocument } from "./modelos.ts";

export const TRANSCRIBE_TASK = "biblioteca.modelo.transcricao";
export const MARK_TASK = "biblioteca.modelo.marcacao";
export const IMPORT_RULE = "modelo-de-documento-v1";

/** How many rounds of questions the firm is asked at most: the next marking makes the model with what it has. */
export const ROUNDS = 2;

/** What a document of its kind must hold and did not. */
export const MISSING_CODES = [
  "outorgante",
  "outorgados",
  "poderes",
  "contratante",
  "contratado",
  "objeto",
  "honorarios",
  "pedidos",
  "fundamentos",
] as const;
export type MissingCode = (typeof MISSING_CODES)[number];

/** Why OneJur refused a document. */
export type ImportRefusal = {
  code: "other_document" | "wrong_kind" | "missing";
  /** What the document is: a model OneJur uses, or another thing. */
  found: ModelDocument | "outro";
  /** What the marking said the document is, in a few words. */
  what: string;
  missing: MissingCode[];
};

/** What OneJur asks the firm of a document: the question, and why the model needs its answer. */
export type ImportQuestion = { question: string; why: string };

/** A round asked and answered, as the marking reads it again. */
export type ImportExchange = { questions: ImportQuestion[]; answers: string[] };

/** Some words of a paragraph a change takes out (as the document writes them) and what goes there. */
export type ModelPiece = { before: string; after: string };

/**
 * A change: the paragraphs it takes the place of (counted from one) and what goes there, or, with pieces, only some
 * words of its one paragraph, the rest of it as the document writes it.
 */
export type ModelChange = { from: number; to: number; text: string; reason: string; pieces: ModelPiece[] };

/** What the document says of the firm itself, as it writes it, once it is the firm's. */
export type FirmData = {
  society: string;
  cnpj: string;
  registration: string;
  lawyers: { name: string; oab: string }[];
  address: { street: string; number: string; complement: string; district: string; city: string; uf: string };
};

/** What the marking prepared. */
export type ImportProposal = {
  name: string;
  document: ModelDocument;
  proceedingKind: "juizado" | "comum" | null;
  /** Of a petition, the passenger module's problem it was written for, when it serves only that one. */
  problem: string | null;
  /** Of a piece of the process, its kind. */
  pieceKind: string | null;
  changes: ModelChange[];
  /** The people of the original case the document names, as it writes them. */
  people: string[];
  /** What the marking asks a lawyer to check. */
  notes: string[];
  /** The paragraphs that hold the firm's own data, kept as the firm wrote them. */
  firmParagraphs: number[];
  firm: FirmData | null;
};

/** What came of a marking. */
export type MarkingOutcome =
  | { kind: "refused"; refusal: ImportRefusal }
  | { kind: "asking"; questions: ImportQuestion[] }
  | { kind: "proposal"; proposal: ImportProposal }
  | { kind: "unusable" };

const DOCUMENT_OF: Record<string, ModelDocument> = {
  peca: "peticao",
  peca_do_processo: "peca_processo",
  procuracao: "procuracao",
  contrato: "contrato",
  declaracao_residencia: "declaracao_residencia",
  declaracao_hipossuficiencia: "declaracao_hipossuficiencia",
};

const PROBLEMS = new Set([
  "delay",
  "cancellation",
  "overbooking",
  "missed_connection",
  "downgrade",
  "baggage_lost",
  "baggage_damaged",
  "baggage_delayed",
  "other",
]);

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const isMissing = (value: unknown): value is MissingCode => (MISSING_CODES as readonly unknown[]).includes(value);
const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** The changes as the marking wrote them, in the order of the text. */
function changesOf(value: unknown): ModelChange[] {
  const changes = (Array.isArray(value) ? value : []).flatMap((item): ModelChange[] => {
    const change = record(item);
    const from = Number(change.de);
    const to = Number(change.ate);
    const pieces = (Array.isArray(change.trechos) ? change.trechos : []).flatMap((piece): ModelPiece[] => {
      const row = record(piece);
      const before = text(row.antes);
      return before ? [{ before, after: text(row.depois) }] : [];
    });
    return Number.isInteger(from) && Number.isInteger(to)
      ? [{ from, to, text: text(change.texto), reason: text(change.motivo).trim(), pieces }]
      : [];
  });
  return changes.sort((a, b) => a.from - b.from);
}

/** Whether every change names paragraphs that exist, in order and apart, and a change by pieces only its one. */
export function changesHold(paragraphs: readonly string[], changes: readonly ModelChange[]): boolean {
  let reached = 0;
  for (const change of changes) {
    if (change.from <= reached || change.to < change.from || change.to > paragraphs.length) return false;
    // A change by pieces is of its one paragraph; a piece the paragraph does not write changes nothing, and what it
    // would have taken out is pointed out by the check.
    if (change.pieces.length > 0 && change.from !== change.to) return false;
    reached = change.to;
  }
  return true;
}

function firmDataOf(value: unknown): FirmData | null {
  const data = record(value);
  const address = record(data.endereco);
  const firm: FirmData = {
    society: text(data.sociedade).trim(),
    cnpj: text(data.cnpj).trim(),
    registration: text(data.registro_da_sociedade).trim(),
    lawyers: (Array.isArray(data.advogados) ? data.advogados : []).flatMap((item) => {
      const row = record(item);
      const oab = text(row.oab).trim();
      return oab ? [{ name: text(row.nome).trim(), oab }] : [];
    }),
    address: {
      street: text(address.logradouro).trim(),
      number: text(address.numero).trim(),
      complement: text(address.complemento).trim(),
      district: text(address.bairro).trim(),
      city: text(address.cidade).trim(),
      uf: text(address.uf).trim(),
    },
  };
  const any =
    firm.society ||
    firm.cnpj ||
    firm.registration ||
    firm.lawyers.length > 0 ||
    Object.values(firm.address).some(Boolean);
  return any ? firm : null;
}

/**
 * What came of the marking's answer: a refusal (another document, one of another kind than the firm sent it as, or
 * one missing what its kind must hold), the questions (never on the last round), or the proposal, which is unusable
 * when a change names paragraphs that do not exist, overlap or come out of order.
 */
export function markingOutcome(
  answer: unknown,
  input: { paragraphs: readonly string[]; expected: ModelDocument | null; lastRound: boolean },
): MarkingOutcome {
  const given = record(answer);
  const found = DOCUMENT_OF[text(given.documento)] ?? null;
  const what = text(given.o_que_e).trim();
  if (!found) return { kind: "refused", refusal: { code: "other_document", found: "outro", what, missing: [] } };
  if (input.expected && found !== input.expected) {
    return { kind: "refused", refusal: { code: "wrong_kind", found, what, missing: [] } };
  }
  const missing = strings(given.faltas).filter(isMissing);
  if (missing.length > 0) return { kind: "refused", refusal: { code: "missing", found, what, missing } };
  const questions = (Array.isArray(given.perguntas) ? given.perguntas : [])
    .flatMap((item): ImportQuestion[] => {
      const row = record(item);
      const question = text(row.pergunta).trim();
      return question ? [{ question, why: text(row.motivo).trim() }] : [];
    })
    .slice(0, 5);
  if (questions.length > 0 && !input.lastRound) return { kind: "asking", questions };
  const changes = changesOf(given.trocas);
  if (!changesHold(input.paragraphs, changes)) return { kind: "unusable" };
  const kind = text(given.tipo_de_processo);
  const piece = text(given.tipo_de_peca);
  const problem = text(given.problema);
  const notes = strings(given.observacoes)
    .map((note) => note.trim())
    .filter(Boolean);
  // A question left open on the last round is something a lawyer checks.
  const open = input.lastRound ? questions.map((asked) => asked.question) : [];
  return {
    kind: "proposal",
    proposal: {
      name: text(given.nome).trim().slice(0, 120),
      document: found,
      proceedingKind: isPieceDocument(found) && (kind === "juizado" || kind === "comum") ? kind : null,
      problem: found === "peticao" && PROBLEMS.has(problem) ? problem : null,
      pieceKind: found === "peca_processo" && /^[a-z][a-z_]{2,40}$/u.test(piece) && piece !== "nenhum" ? piece : null,
      changes,
      people: strings(given.pessoas)
        .map((name) => name.trim())
        .filter(Boolean),
      notes: [...notes, ...open],
      firmParagraphs: (Array.isArray(given.paragrafos_do_escritorio) ? given.paragrafos_do_escritorio : []).filter(
        (at): at is number => Number.isInteger(at) && (at as number) >= 1 && (at as number) <= input.paragraphs.length,
      ),
      firm: firmDataOf(given.dados_do_escritorio),
    },
  };
}

/**
 * What a change writes: its text in the place of its paragraphs, or, with pieces, its one paragraph with only those
 * words replaced, in their order.
 */
function changeText(paragraphs: readonly string[], change: ModelChange): string {
  if (change.pieces.length === 0) return change.text.trim();
  let written = paragraphs[change.from - 1] ?? "";
  for (const piece of change.pieces) written = written.split(piece.before).join(piece.after);
  return written.trim();
}

/** The model: the document's paragraphs, each change in the place of the ones it names, apart by a blank line. */
export function composeModel(paragraphs: readonly string[], changes: readonly ModelChange[]): string {
  const written: string[] = [];
  let next = 1;
  for (const change of changes) {
    written.push(...paragraphs.slice(next - 1, change.from - 1));
    const goes = changeText(paragraphs, change);
    if (goes !== "") written.push(goes);
    next = change.to + 1;
  }
  written.push(...paragraphs.slice(next - 1));
  return written.join("\n\n");
}

/** A change as the screen shows it: why, where, what was there and what goes there. */
export type ChangeShown = { from: number; to: number; reason: string; before: string; after: string };

export function changesShown(paragraphs: readonly string[], changes: readonly ModelChange[]): ChangeShown[] {
  return changes.map((change) => ({
    from: change.from,
    to: change.to,
    reason: change.reason,
    before: paragraphs.slice(change.from - 1, change.to).join("\n\n"),
    after: changeText(paragraphs, change),
  }));
}

// ---------- What the AI never reads, and what still looks like the original case ----------

/** An e-mail, a CPF, a CEP and a telephone taken out of a text before the AI reads it. */
export function maskIdentifiers(value: string): string {
  return (
    String(value ?? "")
      .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu, "[e-mail]")
      // A CPF and a CEP, whatever is written against them but another digit.
      .replace(/(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/gu, "[CPF]")
      .replace(/(?<!\d)\d{5}-\d{3}(?!\d)/gu, "[CEP]")
      .replace(
        /(?:\+?55[\s.-]?)?\(?(?<![\p{L}\p{N}])\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}(?![\p{L}\p{N}])/gu,
        "[telefone]",
      )
  );
}

export const IDENTIFIERS = ["cpf", "cnpj", "cep", "telefone", "email", "oab"] as const;
export type Identifier = (typeof IDENTIFIERS)[number];

export type ModelCheck =
  /** A person of the original case the marking listed, still written in the model. */
  | { kind: "person"; name: string; count: number }
  /** What is written as an identifier that is not the firm's: a CPF or a CNPJ that checks, a CEP, and so on. */
  | { kind: "identifier"; identifier: Identifier; count: number }
  /** Something left to complete in a paper a client signs: OneJur never sends one so. */
  | { kind: "to_complete"; count: number }
  /** A mark its kind does not take. */
  | { kind: "marks"; marks: string[] };

/** A text as names are compared: no accent, no capital, one kind of space. */
const plain = (value: string): string =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();

const escaped = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** Every place a name is written as a whole: never inside a longer word. */
const wholeWord = (name: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, "gu");

/** The people of the original case still written in a text: the longer names first, a first name counted apart. */
function peopleLeft(body: string, people: readonly string[]): ModelCheck[] {
  const names = [...new Map(people.map((name) => [plain(name), name.trim()])).entries()]
    .filter(([key]) => key.replace(/[^\p{L}]/gu, "").length >= 3)
    .sort((a, b) => b[0].length - a[0].length);
  let left = plain(body);
  const found: ModelCheck[] = [];
  for (const [key, name] of names) {
    const pattern = wholeWord(key);
    const count = left.match(pattern)?.length ?? 0;
    if (count === 0) continue;
    found.push({ kind: "person", name, count });
    left = left.replace(pattern, (match) => " ".repeat(match.length));
  }
  return found;
}

/** How each kind of identifier is written, in the order they are read: what one kind took, another never reads. */
const IDENTIFIER_PATTERNS: readonly [Identifier, RegExp, (match: string) => boolean][] = [
  ["email", /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu, () => true],
  ["cnpj", /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/gu, isValidCnpj],
  ["cpf", /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/gu, isValidCpf],
  ["cep", /(?<!\d)\d{5}-\d{3}(?!\d)/gu, () => true],
  ["oab", /\bOAB\s*[/-]?\s*[A-Z]{2}\s*(?:n[º°o.]*\s*)?\d[\d.]*/gu, () => true],
  ["telefone", /(?:\+?55[\s.-]?)?\(?(?<![\p{L}\p{N}])\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}(?![\p{L}\p{N}])/gu, () => true],
];

/** Each identifier a text writes, with its kind and as it is written. */
export function identifiersIn(value: string): { identifier: Identifier; match: string }[] {
  let left = value;
  const found: { identifier: Identifier; match: string }[] = [];
  for (const [identifier, pattern, keep] of IDENTIFIER_PATTERNS) {
    left = left.replace(pattern, (match) => {
      if (!keep(match)) return match;
      found.push({ identifier, match });
      return " ".repeat(match.length);
    });
  }
  return found;
}

/** One identifier however it is written: the digits of a number, a registration's state and number, an e-mail. */
function identifierKey(identifier: Identifier, match: string): string {
  if (identifier === "email") return `email:${match.toLowerCase()}`;
  if (identifier === "oab") {
    const parts = /OAB\s*[/-]?\s*([A-Z]{2})\s*(?:n[º°o.]*\s*)?([\d.]+)/iu.exec(match);
    return parts
      ? `oab:${parts[1]!.toUpperCase()}${parts[2]!.replace(/\D/gu, "").replace(/^0+/u, "")}`
      : `oab:${match}`;
  }
  const digits = match.replace(/\D/gu, "");
  return `${identifier}:${identifier === "telefone" ? digits.replace(/^55(?=\d{10,11}$)/u, "") : digits}`;
}

/** The identifiers of a text, each kind with how many, but the firm's own (never a CPF, which is a person's). */
function identifiersLeft(body: string, firmTexts: readonly string[]): ModelCheck[] {
  const own = new Set(
    firmTexts
      .flatMap(identifiersIn)
      .filter((item) => item.identifier !== "cpf")
      .map((item) => identifierKey(item.identifier, item.match)),
  );
  const counts = new Map<Identifier, number>();
  for (const { identifier, match } of identifiersIn(body)) {
    if (own.has(identifierKey(identifier, match))) continue;
    counts.set(identifier, (counts.get(identifier) ?? 0) + 1);
  }
  return IDENTIFIERS.flatMap((identifier): ModelCheck[] => {
    const count = counts.get(identifier) ?? 0;
    return count > 0 ? [{ kind: "identifier", identifier, count }] : [];
  });
}

/** What the firm gave of itself (its record and its team's registrations), taken as the firm's own in a model. */
export type FirmRecord = {
  name: string;
  /** Digits only. */
  cnpj: string | null;
  /** The society's registration at the bar, as "OAB/GO 1234". */
  society: string | null;
  /** Each registration at the bar as "OAB/GO 12345", with the name when known. */
  lawyers: { name: string | null; oab: string }[];
  address: string | null;
  /** Digits only. */
  postalCode: string | null;
  email: string | null;
  /** Digits only. */
  phone: string | null;
};

const cnpjWritten = (digits: string): string =>
  digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/u, "$1.$2.$3/$4-$5");

/** The firm's own identifiers as the check of a model reads them: never a CPF. */
export function firmRecordTexts(firm: FirmRecord | null | undefined): string[] {
  if (!firm) return [];
  const phone = firm.phone?.replace(/\D/gu, "") ?? "";
  const postal = firm.postalCode?.replace(/\D/gu, "") ?? "";
  return [
    firm.cnpj && /^\d{14}$/u.test(firm.cnpj) ? `CNPJ ${cnpjWritten(firm.cnpj)}` : null,
    firm.society,
    ...firm.lawyers.map((lawyer) => lawyer.oab),
    postal.length === 8 ? `${postal.slice(0, 5)}-${postal.slice(5)}` : null,
    firm.email,
    phone.length >= 10 ? `(${phone.slice(0, 2)}) ${phone.slice(2, -4)}-${phone.slice(-4)}` : null,
  ].filter((item): item is string => typeof item === "string" && item.trim() !== "");
}

/** The firm's record as the marking reads it before the document; e-mail, telephone and CEP never reach it. */
export function firmRecordLines(firm: FirmRecord | null | undefined): string[] {
  if (!firm) return [];
  return [
    firm.name.trim() ? `Nome: ${firm.name.trim()}` : null,
    firm.cnpj && /^\d{14}$/u.test(firm.cnpj) ? `CNPJ: ${cnpjWritten(firm.cnpj)}` : null,
    firm.society ? `Registro da sociedade na OAB: ${firm.society}` : null,
    ...firm.lawyers.map((lawyer) => `Advogado: ${lawyer.name ? `${lawyer.name}, ` : ""}${lawyer.oab}`),
    firm.address ? `Endereço: ${firm.address}` : null,
  ]
    .filter((line): line is string => line !== null)
    .map(maskIdentifiers);
}

/** The paragraphs of the firm's own data, as the document writes them: taken as the firm's in the check. */
export function firmTextsOf(paragraphs: readonly string[], proposal: Pick<ImportProposal, "firmParagraphs">): string[] {
  return [...new Set(proposal.firmParagraphs)].sort((a, b) => a - b).map((at) => paragraphs[at - 1] ?? "");
}

/** What a lawyer should look at in a model OneJur prepared before saving it. */
export function modelChecks(
  body: string,
  people: readonly string[],
  document: ModelDocument,
  firmTexts: readonly string[] = [],
): ModelCheck[] {
  const toComplete = isPieceDocument(document) ? 0 : (body.match(/\[\s*COMPLETAR/giu)?.length ?? 0);
  const marks = unknownMarks(body, document);
  return [
    ...peopleLeft(body, people),
    ...identifiersLeft(body, firmTexts),
    ...(toComplete > 0 ? [{ kind: "to_complete" as const, count: toComplete }] : []),
    ...(marks.length > 0 ? [{ kind: "marks" as const, marks }] : []),
  ];
}

/**
 * Whether OneJur saves a model it prepared by itself: only a text with nothing a lawyer should look at, neither what
 * still looks like the original case nor anything the marking asked a lawyer to check. Otherwise it waits, with why.
 */
export function saveGate(input: {
  body: string;
  people: readonly string[];
  document: ModelDocument;
  notes: readonly string[];
  firmTexts?: readonly string[];
}): { save: true } | { save: false; reason: "checks" | "notes" } {
  if (modelChecks(input.body, input.people, input.document, input.firmTexts ?? []).length > 0) {
    return { save: false, reason: "checks" };
  }
  if (input.notes.some((note) => note.trim() !== "")) return { save: false, reason: "notes" };
  return { save: true };
}

/** What the firm sent a document as, in the words the marking reads. */
const SENT_AS: Record<ModelDocument, string> = {
  peticao: "a petição inicial que o escritório usa",
  peca_processo: "uma peça que o escritório apresenta num processo em curso",
  procuracao: "a procuração que o escritório usa",
  contrato: "o contrato de honorários que o escritório usa",
  declaracao_residencia: "a declaração de residência que o escritório usa",
  declaracao_hipossuficiencia: "a declaração de hipossuficiência que o escritório usa",
};

/**
 * What the marking reads: what the firm sent the document as, the firm's record, each paragraph after its number,
 * and the rounds asked before with the firm's answers, every e-mail, CPF, CEP and telephone taken out. The name of
 * the file is never in it: a lawyer names a petition after its client.
 */
export function markingBriefing(
  paragraphs: readonly string[],
  context: {
    expected?: ModelDocument | null;
    exchanges?: readonly ImportExchange[];
    lastRound?: boolean;
    firm?: FirmRecord | null;
  } = {},
): string {
  const purpose = context.expected
    ? `O escritório mandou este documento como ${SENT_AS[context.expected]}.`
    : "O escritório mandou este documento para virar um modelo, sem dizer qual.";
  const rounds = (context.exchanges ?? []).map((round, index) =>
    [
      `Rodada ${index + 1}:`,
      ...round.questions.map((asked, at) => {
        const answer = (round.answers[at] ?? "").trim();
        return `Pergunta: ${maskIdentifiers(asked.question)}\nResposta: ${answer ? maskIdentifiers(answer) : "(sem resposta)"}`;
      }),
    ].join("\n"),
  );
  const lines = firmRecordLines(context.firm);
  return [
    purpose,
    ...(lines.length > 0 ? [["Os dados do escritório no cadastro:", ...lines].join("\n")] : []),
    `Documento com ${paragraphs.length} parágrafos, cada um depois do seu número.`,
    ...paragraphs.map((paragraph, index) => `§${index + 1}\n${maskIdentifiers(paragraph)}`),
    ...(rounds.length > 0 ? ["Perguntas que você já fez e o que o escritório respondeu.", ...rounds] : []),
    ...(context.lastRound ? ["Esta é a última rodada: não faça perguntas."] : []),
  ].join("\n\n");
}

/** The fields of the firm's record a document of the firm may fill (the reading rule's names). */
export type OfficeField =
  | "postal_code"
  | "street"
  | "address_number"
  | "complement"
  | "district"
  | "city"
  | "uf"
  | "email"
  | "phone"
  | "society_uf"
  | "society_number"
  | "cnpj";

const UF = /^[A-Z]{2}$/u;

/**
 * What a document of the firm says of the firm, for its record where the record has nothing (parity IA-056): only once
 * the marking took the data as the firm's own (its paragraphs named), the address as the marking read it, the CEP, the
 * e-mail and the telephone read by rule from those paragraphs (the AI never sees them), the society's registration and
 * a CNPJ that checks and is written there. Never a CPF: it is a person's.
 */
export function officeOf(proposal: Pick<ImportProposal, "firm" | "firmParagraphs">, firmTexts: readonly string[]) {
  const office: Partial<Record<OfficeField, string>> = {};
  const firm = proposal.firm;
  if (!firm || proposal.firmParagraphs.length === 0) return office;
  const words = firmTexts.join("\n");
  const found = identifiersIn(words);
  const first = (kind: Identifier) => found.find((item) => item.identifier === kind)?.match ?? "";
  const a = firm.address;
  const uf = a.uf.toUpperCase();
  if (a.street.length >= 2 && a.city.length >= 2 && UF.test(uf)) {
    const postal = first("cep").replace(/\D/gu, "");
    if (postal.length === 8) office.postal_code = postal;
    office.street = a.street.slice(0, 160);
    if (a.number) office.address_number = a.number.slice(0, 20);
    if (a.complement) office.complement = a.complement.slice(0, 80);
    if (a.district.length >= 2) office.district = a.district.slice(0, 80);
    office.city = a.city.slice(0, 80);
    office.uf = uf;
  }
  const email = first("email").toLowerCase();
  if (email) office.email = email;
  const phone = first("telefone")
    .replace(/\D/gu, "")
    .replace(/^55(?=\d{10,11}$)/u, "");
  if (phone.length === 10 || phone.length === 11) office.phone = phone;
  const society = /OAB\s*[/-]?\s*([A-Z]{2})\s*(?:n[º°o.]*\s*)?([\d.]+)/iu.exec(firm.registration);
  if (society) {
    office.society_uf = society[1]!.toUpperCase();
    office.society_number = society[2]!.replace(/\D/gu, "").replace(/^0+/u, "");
  }
  const cnpj = firm.cnpj.replace(/\D/gu, "");
  if (isValidCnpj(cnpj) && words.replace(/\D/gu, "").includes(cnpj)) office.cnpj = cnpj;
  return office;
}
