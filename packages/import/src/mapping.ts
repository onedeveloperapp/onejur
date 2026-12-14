/**
 * Which column of a firm's spreadsheet is which fact of a lawsuit, or of an
 * open deadline of the system it used before. Systems name the same thing in
 * their own ways ("Número do processo", "Nº CNJ", "Processo"): each fact has
 * the names it is known by, a column serves one fact, and the person confirms
 * the guess before anything is read by it. Pure.
 */
import { parseDateValue, resolveDateOrder } from "./dates.ts";
import type { ParsedTable } from "./table.ts";

/** What a line of a portfolio may say of a lawsuit. The first two are what a line cannot go without. */
export const PORTFOLIO_FIELDS = [
  "cnj",
  "client_name",
  "client_document",
  "opponent",
  "unit",
  "comarca",
  "kind",
  "filed_on",
  "status",
  "folder",
  "responsible",
  "claim_value",
  "notes",
] as const;

export type PortfolioField = (typeof PORTFOLIO_FIELDS)[number];

export const REQUIRED_FIELDS: readonly PortfolioField[] = ["cnj", "client_name"];

/** A field to the column it is read from. */
export type ColumnMapping = Partial<Record<PortfolioField, number>>;

/** A header as it is compared: no accents, no case, letters and digits only. */
export const normalizeHeader = (header: string): string =>
  header
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The names each fact is known by, the most telling first. */
const NAMES: Record<PortfolioField, readonly string[]> = {
  cnj: [
    "numero do processo",
    "numero processo",
    "n do processo",
    "n processo",
    "no processo",
    "num processo",
    "numero cnj",
    "numero unico",
    "numeracao unica",
    "cnj",
    "processo",
    "processos",
    "numero",
    "n",
    "num",
  ],
  client_name: [
    "nome do cliente",
    "cliente",
    "clientes",
    "parte cliente",
    "autor",
    "autores",
    "parte autora",
    "requerente",
    "requerentes",
    "polo ativo",
    "nome",
  ],
  client_document: [
    "cpf cnpj do cliente",
    "cpf do cliente",
    "cliente cpf cnpj",
    "cliente cpf",
    "cpf cnpj cliente",
    "cpf cliente",
    "cpf cnpj",
    "cpf",
    "documento do cliente",
    "documento",
  ],
  opponent: [
    "parte contraria",
    "partes contrarias",
    "contrario",
    "adverso",
    "polo passivo",
    "parte re",
    "requerido",
    "requeridos",
    "reu",
    "reus",
    "companhia aerea",
    "companhia",
    "cia aerea",
  ],
  unit: ["orgao julgador", "vara juizo", "juizo", "vara", "serventia", "juizado", "orgao"],
  comarca: ["comarca", "foro", "cidade"],
  kind: ["tipo de acao", "classe processual", "classe", "procedimento", "rito", "acao", "natureza", "tipo"],
  filed_on: [
    "data de distribuicao",
    "data da distribuicao",
    "data distribuicao",
    "distribuido em",
    "distribuicao",
    "data de ajuizamento",
    "data do ajuizamento",
    "ajuizamento",
    "data do protocolo",
    "data de protocolo",
  ],
  status: ["situacao do processo", "situacao", "status do processo", "status", "fase"],
  folder: ["numero da pasta", "pasta", "numero interno", "codigo interno", "controle", "codigo", "id"],
  responsible: ["advogado responsavel", "responsavel", "advogado"],
  claim_value: ["valor da causa", "valor da acao", "valor"],
  notes: ["observacoes", "observacao", "obs", "anotacoes", "descricao", "titulo"],
};

/**
 * Names too short or too common to be read inside a longer header ("Número da pasta" is no lawsuit's
 * number): they name a fact only as the whole header.
 */
const WHOLE_ONLY = new Set(["numero", "n", "num", "orgao", "processos"]);

/**
 * The column of each fact, guessed from the headers: a header that is one of a fact's names first, then one
 * that starts with a name, then one that holds it as a whole word. A column is taken once, by the fact that
 * names it best.
 */
export function guessColumnMapping(headers: readonly string[]): ColumnMapping {
  const plain = headers.map(normalizeHeader);
  const taken = new Set<number>();
  const mapping: ColumnMapping = {};
  const tests: ((header: string, name: string) => boolean)[] = [
    (header, name) => header === name,
    (header, name) => !WHOLE_ONLY.has(name) && header.startsWith(`${name} `),
    (header, name) => !WHOLE_ONLY.has(name) && ` ${header} `.includes(` ${name} `),
  ];
  for (const test of tests) {
    for (const field of PORTFOLIO_FIELDS) {
      if (mapping[field] !== undefined) continue;
      for (const name of NAMES[field]) {
        const index = plain.findIndex((header, column) => !taken.has(column) && header !== "" && test(header, name));
        if (index !== -1) {
          mapping[field] = index;
          taken.add(index);
          break;
        }
      }
    }
  }
  return mapping;
}

/** The facts a line cannot go without that no column gives yet. */
export const missingRequired = (mapping: ColumnMapping): PortfolioField[] =>
  REQUIRED_FIELDS.filter((field) => mapping[field] === undefined);

// ---------- The open deadlines of the previous system (parity TB-044) ----------

/** What a line of a spreadsheet of open deadlines says. The first three are what a line cannot go without. */
export const DEADLINE_FIELDS = ["cnj", "title", "due_on", "starts_on", "responsible"] as const;

export type DeadlineField = (typeof DEADLINE_FIELDS)[number];

export const DEADLINE_REQUIRED: readonly DeadlineField[] = ["cnj", "title", "due_on"];

/** A fact of a deadline to the column it is read from. */
export type DeadlineMapping = Partial<Record<DeadlineField, number>>;

/** The names a system writes each fact of a deadline by, the most telling first. */
const DEADLINE_NAMES: Record<DeadlineField, readonly string[]> = {
  due_on: [
    "data fatal",
    "prazo fatal",
    "data do vencimento",
    "data de vencimento",
    "vencimento",
    "vence em",
    "data final",
    "data do prazo",
    "fatal",
  ],
  starts_on: [
    "inicio do prazo",
    "data de inicio",
    "data do inicio",
    "inicio",
    "data da publicacao",
    "publicacao",
    "data da intimacao",
    "intimacao",
    "data da disponibilizacao",
    "disponibilizacao",
  ],
  cnj: NAMES.cnj,
  responsible: ["advogado responsavel", "responsavel", "advogado", "atribuido a", "usuario"],
  title: ["o que fazer", "descricao", "tarefa", "providencia", "atividade", "ato", "titulo", "prazo"],
};

/** The order a header is matched in: "Prazo fatal" is the day, never what to do. */
const DEADLINE_ORDER: readonly DeadlineField[] = ["due_on", "starts_on", "cnj", "responsible", "title"];

/** Names that say a fact of a deadline only as the whole header ("Prazo em dias" is no task). */
const DEADLINE_WHOLE_ONLY = new Set([...WHOLE_ONLY, "prazo", "fatal", "ato"]);

/**
 * The column of each fact of a deadline, guessed from the headers as a portfolio's are, the day it falls before what
 * to do, so a "Prazo fatal" is never read as the task. A column is taken once.
 */
export function guessDeadlineMapping(headers: readonly string[]): DeadlineMapping {
  const plain = headers.map(normalizeHeader);
  const taken = new Set<number>();
  const mapping: DeadlineMapping = {};
  const tests: ((header: string, name: string) => boolean)[] = [
    (header, name) => header === name,
    (header, name) => !DEADLINE_WHOLE_ONLY.has(name) && header.startsWith(`${name} `),
    (header, name) => !DEADLINE_WHOLE_ONLY.has(name) && ` ${header} `.includes(` ${name} `),
  ];
  for (const test of tests) {
    for (const field of DEADLINE_ORDER) {
      if (mapping[field] !== undefined) continue;
      for (const name of DEADLINE_NAMES[field]) {
        const index = plain.findIndex((header, column) => !taken.has(column) && header !== "" && test(header, name));
        if (index !== -1) {
          mapping[field] = index;
          taken.add(index);
          break;
        }
      }
    }
  }
  return mapping;
}

/** How much a line of a sheet reads as the headers of a spreadsheet of deadlines: how many facts its cells name. */
export const deadlineHeaderScore = (row: readonly string[]): number => Object.keys(guessDeadlineMapping(row)).length;

/** The facts a line of deadlines cannot go without that no column gives yet. */
export const missingDeadlineFields = (mapping: DeadlineMapping): DeadlineField[] =>
  DEADLINE_REQUIRED.filter((field) => mapping[field] === undefined);

/** A line of the spreadsheet as the server reads it: the cells as written, the days as "YYYY-MM-DD". */
export type DeadlineLine = {
  /** The line of the file, as the person sees it in the spreadsheet. */
  line: number;
  cnj: string;
  title: string;
  /** Null when the cell is empty or is no day. */
  due_on: string | null;
  starts_on: string | null;
  /** A start was written that is no day: the line says so, never taken for one with no start. */
  starts_unread: boolean;
  responsible: string | null;
};

/**
 * Every filled line of the table, read by the columns chosen; the days of a column read in the order that column
 * writes them (day first unless its values say otherwise). A line with no number, no task and no day is no line.
 */
export function deadlineLines(table: ParsedTable, mapping: DeadlineMapping): DeadlineLine[] {
  const cell = (row: readonly string[], field: DeadlineField): string => {
    const index = mapping[field];
    return index === undefined ? "" : String(row[index] ?? "").trim();
  };
  const dueOrder = resolveDateOrder(table.rows.map((row) => cell(row, "due_on")));
  const startOrder = resolveDateOrder(table.rows.map((row) => cell(row, "starts_on")));
  return table.rows.flatMap((row, index) => {
    const cnj = cell(row, "cnj");
    const title = cell(row, "title");
    const due = cell(row, "due_on");
    if (!cnj && !title && !due) return [];
    const start = cell(row, "starts_on");
    const startsOn = start ? parseDateValue(start, startOrder) : null;
    return [
      {
        line: table.lines[index] ?? index + 2,
        cnj,
        title,
        due_on: due ? parseDateValue(due, dueOrder) : null,
        starts_on: startsOn,
        starts_unread: start !== "" && startsOn === null,
        responsible: cell(row, "responsible") || null,
      },
    ];
  });
}

/** The day as a person writes it: "2099-03-24" is "24/03/2099". */
const dayInWords = (day: string | null): string => (day ? day.split("-").reverse().join("/") : "");

/** A cell of a CSV that Excel opens in Brazil: separated by semicolons, quoted when it must be. */
const csvCell = (value: string): string => (/[;"\n\r]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value);

/**
 * Lines of the spreadsheet as a CSV a person opens in Excel (the line, the number, what to do and the day), under
 * headers in their words: the lines already past in the previous system, to check there whether the act was done.
 */
export function deadlineLinesCsv(lines: readonly DeadlineLine[], headers: readonly string[]): string {
  const body = lines.map((line) =>
    [String(line.line), line.cnj, line.title, dayInWords(line.due_on)].map(csvCell).join(";"),
  );
  return ["﻿" + headers.map(csvCell).join(";"), ...body].join("\r\n") + "\r\n";
}
