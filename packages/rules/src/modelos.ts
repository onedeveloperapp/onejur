/**
 * The models of the library (parity IA-053, IA-054): what a model writes, and the marks each kind of model takes, the
 * places OneJur fills from the case when it writes from the model (a mark is `[[NAME]]`). A piece a lawyer files takes
 * the piece's marks, which hold what identifies a person only once the piece is approved, so the AI is never handed a
 * CPF or an address; a paper a client signs takes the person's own. A mark no kind takes is a typo the model is not
 * saved with. What a model or a piece still lacks is written `[COMPLETAR: what]`, said outside the text. Pure.
 */

export const MODEL_RULE = "modelos-v1";

/**
 * What a model writes: the petition that opens a lawsuit, a piece of a lawsuit in course (of a kind of piece), a power
 * of attorney, a fee contract, a declaration of residence or one of economic hardship.
 */
export const MODEL_DOCUMENTS = [
  "peticao",
  "peca_processo",
  "procuracao",
  "contrato",
  "declaracao_residencia",
  "declaracao_hipossuficiencia",
] as const;
export type ModelDocument = (typeof MODEL_DOCUMENTS)[number];

export const isModelDocument = (value: unknown): value is ModelDocument =>
  (MODEL_DOCUMENTS as readonly unknown[]).includes(value);

/** A piece a lawyer files (the petition, a piece of the process), never a paper a client signs. */
export const isPieceDocument = (document: ModelDocument): boolean =>
  document === "peticao" || document === "peca_processo";

/** The marks of a piece: filled when the piece is approved, from the lawsuit's record. */
export const PIECE_MARKS = [
  "PARTES",
  "NOMES_DAS_PARTES",
  "RE",
  "JUIZO",
  "VALOR_DA_CAUSA",
  "PEDIDO_POR_PARTE",
  "ADVOGADOS",
  "GRATUIDADE",
  "PEDIDO_GRATUIDADE",
  "PRIORIDADE",
] as const;

/** The marks of a paper a person signs: filled for that person when OneJur issues the paper. */
export const PAPER_MARKS = [
  "OUTORGANTE",
  "CONTRATANTE",
  "OUTORGADOS",
  "ESCRITORIO",
  "RE",
  "OBJETO",
  "LOCAL_DATA",
  "NOME",
  "NACIONALIDADE",
  "ESTADO_CIVIL",
  "PROFISSAO",
  "CPF",
  "NASCIMENTO",
  "ENDERECO",
  "CEP",
  "EMAIL",
  "TELEFONE",
  "REPRESENTADOS",
  "DATA",
] as const;

/** Only a declaration of residence: who holds the bill and who they are to the client. */
export const RESIDENCE_MARKS = ["TITULAR", "RELACAO"] as const;

/** Only a declaration of economic hardship: who asks. */
export const HARDSHIP_MARKS = ["GRATUIDADE_PARA"] as const;

export type ModelMark =
  | (typeof PIECE_MARKS)[number]
  | (typeof PAPER_MARKS)[number]
  | (typeof RESIDENCE_MARKS)[number]
  | (typeof HARDSHIP_MARKS)[number];

/** The marks a model of a kind may use, in the order a screen offers them. */
export function modelMarks(document: ModelDocument): readonly ModelMark[] {
  if (isPieceDocument(document)) return PIECE_MARKS;
  if (document === "declaracao_residencia") return [...PAPER_MARKS, ...RESIDENCE_MARKS];
  if (document === "declaracao_hipossuficiencia") return [...PAPER_MARKS, ...HARDSHIP_MARKS];
  return PAPER_MARKS;
}

const MARK = /\[\[([^\]]{0,60})\]\]/gu;

/** The marks a text writes, each once, in the order they first appear. */
export function marksOf(text: string): string[] {
  const found = new Set<string>();
  for (const match of String(text ?? "").matchAll(MARK)) found.add(match[1]!);
  return [...found];
}

/** The marks of a text that its kind does not take: a typo to put right before the model is saved. */
export function unknownMarks(text: string, document: ModelDocument): string[] {
  const known = new Set<string>(modelMarks(document));
  return marksOf(text).filter((mark) => !known.has(mark));
}

/** What a model or a piece still lacks, written `[COMPLETAR]` or `[COMPLETAR: o voo]`. */
const GAP = /\[\s*completar\b([^\]]*)\]/giu;

export interface Gap {
  /** As the text writes it. */
  mark: string;
  /** What it asks, without the word itself; empty when it asks nothing in particular. */
  label: string;
  times: number;
}

/** What a text lacks, each mark once, in the order it first appears. */
export function gapsOf(text: string): Gap[] {
  const found = new Map<string, Gap>();
  for (const match of String(text ?? "").matchAll(GAP)) {
    const known = found.get(match[0]);
    if (known) {
      known.times += 1;
      continue;
    }
    const label = (match[1] ?? "")
      .replace(/^[\s:;,.-]+/u, "")
      .replace(/\s+/gu, " ")
      .trim();
    found.set(match[0], { mark: match[0], label, times: 1 });
  }
  return [...found.values()];
}

/** The text with each gap answered written in its place, every time it appears; a gap left blank stays. */
export function fillGaps(text: string, answers: Readonly<Record<string, string>>): string {
  return text.replace(GAP, (mark) => {
    const answer = answers[mark]?.trim();
    return answer ? answer : mark;
  });
}

/** Why a model cannot be saved as it is written, before the database's own checks. */
export type ModelProblem = { code: "model_document" } | { code: "model_marks"; marks: string[] };

/** The checks of the rule on a model about to be saved: its kind, and every mark one its kind takes. */
export function checkModel(document: string, body: string): ModelProblem | null {
  if (!isModelDocument(document)) return { code: "model_document" };
  const unknown = unknownMarks(body, document);
  return unknown.length > 0 ? { code: "model_marks", marks: unknown } : null;
}

/**
 * What a power of attorney grants of the special powers the CPC asks to be written (art. 105; parity IA-057): receiving
 * and giving discharge (what the client's money released by the court to the firm needs) and signing a declaration of
 * economic hardship (what free justice asked in the client's name needs). Read from the model's words: a power is
 * granted only where its words are there. The screen says OneJur read it and may err.
 */
export type AttorneyPowers = { discharge: boolean; hardship: boolean };

export function attorneyPowers(body: string): AttorneyPowers {
  const plain = String(body ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/gu, " ");
  return {
    discharge: /\bdar (plena |geral )?quitacao\b/u.test(plain),
    hardship: /\b(declaracao|declaracoes|declarar)( de| a)? (hipossuficiencia|pobreza)\b/u.test(plain),
  };
}
