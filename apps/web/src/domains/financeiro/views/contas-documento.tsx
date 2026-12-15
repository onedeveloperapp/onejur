"use client";

// A document that fills a bill or an entry (docs/PLANO.md 4.7, F10; FI-010, FI-024; the product rule that a
// registration starts from documents): the generic island of F2 (ReadDocument) sends the file to the books' purpose and
// asks OneJur to read it for the way of the money; what passed the form's checks (the rule documento-financeiro, run in
// the worker) is handed to the form, which marks each field it filled "Lido do documento" until the person writes over
// it. The island says what OneJur read in one line, that it may err, and what it left out (a typed line that did not
// check). It is mounted by the panel of a new bill and by the panel of a new entry, each giving its own actions.
import { ReadDocument, type ReadDocumentActions, type ReadDocumentWords } from "../../../ui/read-document.tsx";

/** What OneJur read of a document of the books, as the worker kept it (FinanceDocumentRead). */
export interface BooksReading {
  kind: string;
  legible: boolean;
  counterparty: string | null;
  cents: number | null;
  dueOn: string | null;
  /** YYYY-MM. */
  competence: string | null;
  paidOn: string | null;
  typedLine: string | null;
  barcode: string | null;
  lineFailed: boolean;
  valueFromLine: boolean;
  description: string | null;
  categoryId: string | null;
  notes: string | null;
}

export interface BooksDocumentWords extends ReadDocumentWords {
  /** "O {brand} leu {kind}. Confira cada campo: ele pode errar." */
  read: string;
  /** What each kind is called in that sentence ("a conta de consumo"). */
  kinds: Record<string, string>;
  /** Said after it when the document had a typed line that did not check. */
  lineFailed: string;
  /** Said in place of the sentence when the document could not be read. */
  notLegible: string;
}

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;

/** The reading as the form takes it; anything of another shape is read as nothing. */
export function booksReadingOf(raw: Record<string, unknown>): BooksReading {
  return {
    kind: text(raw.kind) ?? "outro",
    legible: raw.legible !== false,
    counterparty: text(raw.counterparty),
    cents: whole(raw.cents),
    dueOn: text(raw.dueOn),
    competence: text(raw.competence),
    paidOn: text(raw.paidOn),
    typedLine: text(raw.typedLine),
    barcode: text(raw.barcode),
    lineFailed: raw.lineFailed === true,
    valueFromLine: raw.valueFromLine === true,
    description: text(raw.description),
    categoryId: text(raw.categoryId),
    notes: text(raw.notes),
  };
}

/** The fields of a new entry a reading fills (the panel of an entry): its value, its day, who, what and the category. */
export function entryFromReading(read: BooksReading): {
  cents: number | null;
  occurred_on: string | null;
  competence: string | null;
  counterparty: string | null;
  description: string | null;
  category_id: string | null;
} {
  return {
    cents: read.cents,
    occurred_on: read.paidOn ?? read.dueOn,
    competence: read.competence,
    counterparty: read.counterparty,
    description: read.description,
    category_id: read.categoryId,
  };
}

export function BooksDocument({
  actions,
  words,
  onRead,
}: {
  /** start and finish of the books' purpose, request bound to the way of the money and what it fills. */
  actions: ReadDocumentActions;
  words: BooksDocumentWords;
  /** The form fills its fields from what was read and keeps the file with the record. */
  onRead: (read: BooksReading, fileId: string) => void;
}) {
  return (
    <ReadDocument
      actions={actions}
      words={words}
      onRead={(result, fileId) => {
        const read = booksReadingOf(result);
        onRead(read, fileId);
        if (!read.legible) return words.notLegible;
        const said = words.read.replace("{kind}", words.kinds[read.kind] ?? words.kinds.outro ?? "");
        return read.lineFailed ? `${said} ${words.lineFailed}` : said;
      }}
    />
  );
}
