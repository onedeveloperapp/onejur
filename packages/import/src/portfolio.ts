import { isValidCpf, onlyDigits } from "@onejur/fields";
import { areaOfLawsuit } from "@onejur/rules/areas";
import { formatCnj, parseCnj } from "@onejur/rules/cnj";
import { parseDateValue, resolveDateOrder } from "./dates.ts";
import { type ColumnMapping, guessColumnMapping, type PortfolioField } from "./mapping.ts";
import { namesMatch } from "./names.ts";
import type { ParsedTable } from "./table.ts";

/**
 * A firm's portfolio as it comes from the system it used before: one line a lawsuit. Each line is read into what
 * OneJur keeps of a lawsuit already in court (its number, its client, the court its number names, its unit, the day
 * it was distributed, whether it ended) and what it would do: open a case, or nothing because the firm already has
 * that lawsuit, the file repeats it, or the line cannot be read. The lawsuit's number is what a line is matched by:
 * the same number is the same lawsuit, whoever typed it.
 *
 * General: no module reads here (a module's import enters by its own registry). Pure: the lawsuits the firm has and
 * the courts are handed in. It decides nothing of a claim.
 */

/** What a line would do. */
export type RowAction = "create" | "exists" | "duplicate" | "error";

/** Why a line cannot be read: it does not go. */
export const ROW_ERRORS = ["missing_cnj", "imprecise_cnj", "invalid_cnj", "court_not_known", "missing_client"] as const;
export type RowError = (typeof ROW_ERRORS)[number];

/** What was left out of a line that goes on: the lawsuit is brought without it. */
export const ROW_WARNINGS = [
  "invalid_cpf",
  "company_document",
  "cpf_other_name",
  "invalid_date",
  "old_date",
  "future_date",
] as const;
export type RowWarning = (typeof ROW_WARNINGS)[number];

/** Each has words in the catalog. */
export type RowProblem = RowError | RowWarning;

/** What goes to the server of a line that opens a case. */
export type PortfolioRow = {
  line: number;
  cnj: string;
  client_name: string;
  cpf: string | null;
  kind: "juizado" | "comum";
  court: string;
  unit: string | null;
  comarca: string | null;
  filed_on: string | null;
  closed: boolean;
  /** The firm's own note on the case: where it came from and what the old system said of it. */
  summary: string | null;
  /** The area of the firm the lawsuit goes to; null until the areas are read (`withAreas`). */
  area_id: string | null;
  /** The lawsuit's class as the spreadsheet names it (its column of the kind of action), its case's kind of case. */
  class_name: string | null;
};

export type StagedRow = {
  /** The line of the spreadsheet, as the person sees it. */
  line: number;
  action: RowAction;
  /** Why it is an error. */
  error: RowError | null;
  /** What was left out of a line that goes on (a CPF that is none, a day that is none). */
  warnings: RowWarning[];
  /** The number, with its mask when it is one; as typed otherwise. */
  cnjLabel: string;
  clientName: string;
  /** Whether the other party is the INSS, which tells a federal lawsuit's area. */
  againstInss: boolean;
  row: PortfolioRow | null;
};

export type PortfolioPreview = {
  rows: StagedRow[];
  summary: Record<RowAction, number>;
  /** How many lines each problem is in, errors and warnings alike. */
  problems: Partial<Record<RowProblem, number>>;
  /** What the old system wrote of the lawsuits read as ended, the most frequent first. */
  endedStatuses: { label: string; lines: number }[];
};

/** A court OneJur knows, by the segment and the code a lawsuit's number gives it (`ref.courts`). */
export type KnownCourt = { acronym: string; segment: string; code: string };

export type PreviewInput = {
  table: ParsedTable;
  mapping: ColumnMapping;
  /** The numbers (20 digits) of the lawsuits the firm already has. */
  existing: ReadonlySet<string>;
  courts: readonly KnownCourt[];
  /** The system the spreadsheet came from, as the person names it. */
  source: string | null;
  /** Today, "YYYY-MM-DD": a lawsuit is not distributed tomorrow. */
  today: string;
  /** The oldest day a lawsuit is taken to be distributed on (the setting `import`): before it, a day is none. */
  oldestDay: string;
};

const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const tidy = (text: string, most: number): string | null => {
  const cut = text.replace(/\s+/g, " ").trim().slice(0, most);
  return cut === "" ? null : cut;
};

/**
 * A number Excel kept as a number of more than fifteen digits, which it does not keep whole: it shows it
 * with an exponent ("5,12346E+19"), and whatever twenty digits it is turned back into are not the ones typed.
 */
const IMPRECISE = /^\s*[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+\s*$/;
/** A number written with no mask (digits, and the dots, commas and spaces of a number's format). */
const UNMASKED = /^[\d.,\s]+$/;

/**
 * Whether a cell is a number Excel did not keep whole: one with an exponent, or one written in full whose
 * digits past the fifteenth are all zeros ("50001236020998000000"), which is what Excel writes of a number of
 * twenty digits it kept as a number. A lawsuit's number typed with its mask is never one.
 */
export function isImpreciseNumber(cell: string): boolean {
  if (IMPRECISE.test(cell)) return true;
  if (!UNMASKED.test(cell)) return false;
  const significant = onlyDigits(cell).replace(/^0+/, "");
  return significant.length > 15 && /^0+$/.test(significant.slice(15));
}

/**
 * A lawsuit's number from a cell: its twenty digits when they are a valid number. A number that lost the
 * zeros before it (a spreadsheet keeps "0001234-..." typed as a number without them) is given them back,
 * when what comes of it is a valid number. One Excel rounded is none: its digits are not the lawsuit's.
 */
export function cnjOf(cell: string): string | null {
  if (isImpreciseNumber(cell)) return null;
  const digits = onlyDigits(cell);
  if (digits.length === 20) return parseCnj(digits) ? digits : null;
  if (digits.length >= 14 && digits.length < 20) {
    const padded = digits.padStart(20, "0");
    return parseCnj(padded) ? padded : null;
  }
  return null;
}

/**
 * Whether a lawsuit ended, by what the old system says of it. Only the words that say it ended for the firm
 * (archived, closed, extinguished, finished); never a lawsuit archived provisionally, suspended, awaiting
 * something, sent back to another instance ("baixado à origem"), a negation ("não arquivado"), nor a final
 * judgment ("transitado em julgado"), which still has its enforcement ahead: a lawsuit taken for ended is one
 * nobody follows in court, which is the worse mistake of the two.
 */
export function endedBy(status: string): boolean {
  const said = ` ${plain(status)} `;
  if (said.trim() === "") return false;
  if (/\b(nao|sem)\s+(?:[a-z]+\s+){0,2}(arquivad|encerrad|baixad|finalizad|extint|conclu)/.test(said)) return false;
  if (/\b(provisori|sobrestad|suspens|aguardand)/.test(said)) return false;
  if (/\b(baixad|remetid|devolvid|retornad)[a-z]*\s+(a|ao|aos|as|para)\b/.test(said)) return false;
  return /\b(arquivad|arquivament|encerrad|baixad|baixa definitiv|finalizad|extint|concluid)/.test(said);
}

/**
 * How much a line of a sheet reads as the headers of a portfolio: how many facts of a lawsuit its cells name
 * (two say it is the line of the headers). A line with a lawsuit's number in it, whole or cut by Excel, is a
 * line of data (-1): the headers are above it.
 */
export function portfolioHeaderScore(row: readonly string[]): number {
  if (row.some((cell) => cnjOf(cell) !== null || isImpreciseNumber(cell))) return -1;
  return Object.keys(guessColumnMapping(row)).length;
}

/**
 * For each CPF of a file, the name it goes with: the one most of its lines carry (the first on a tie), its
 * spellings counted as one name. A mother's three lawsuits and her son's one under her CPF give it to her.
 */
export function cpfOwnersOf(lines: readonly (readonly [document: string, name: string])[]): Map<string, string> {
  const tallies = new Map<string, { name: string; lines: number }[]>();
  for (const [document, typedName] of lines) {
    const digits = onlyDigits(document);
    if (digits.length === 0 || digits.length > 11) continue;
    const cpf = digits.padStart(11, "0");
    if (!isValidCpf(cpf)) continue;
    const name = tidy(typedName, 160);
    if (!name) continue;
    const names = tallies.get(cpf) ?? [];
    const same = names.find((known) => namesMatch(known.name, name));
    if (same) same.lines += 1;
    else names.push({ name, lines: 1 });
    tallies.set(cpf, names);
  }
  const owners = new Map<string, string>();
  for (const [cpf, names] of tallies) {
    const best = names.reduce((most, item) => (item.lines > most.lines ? item : most));
    owners.set(cpf, best.name);
  }
  return owners;
}

/** The class a lawsuit's line names, as the database keeps a kind of case (2 to 80 characters, no control character). */
const classOf = (typed: string): string | null => {
  const said = tidy(typed.replace(/\p{Cc}/gu, " "), 80);
  return said !== null && said.length >= 2 ? said : null;
};

/** An area of the firm a lawsuit may go to: its own, or a module's while the firm has it. */
export type ImportArea = { id: string; name: string; lawArea: string | null; module: string | null };

/** How OneJur read the lines' areas: how many went to each area of the firm, and how many it did not read. */
export type AreaReading = {
  /** The areas the lines were read into, the most lines first. */
  read: { area: ImportArea; lines: number }[];
  /** The lines whose court and class said no area of the firm's: they go to the area the person picked. */
  unread: number;
};

/** The INSS as the other party is compared (no accents, no case). */
const INSS = /\b(inss|instituto nacional do seguro social)\b/;

/**
 * Each line that opens a case, with the area of the firm it goes to: the area its court and its class say
 * (`areaOfLawsuit`), as the firm has it; a line whose court and class say none of the firm's goes to `fallback`, the
 * area the person picked. A module's area is never read here (it needs the module's own reading): it is only where
 * the person picks it. Pure: the choice of an area never reads the file again.
 */
export function withAreas(
  preview: PortfolioPreview,
  areas: readonly ImportArea[],
  fallback: string | null,
): { preview: PortfolioPreview; reading: AreaReading } {
  const counts = new Map<string, number>();
  let unread = 0;
  const own = areas.filter((area) => area.module === null);
  const rows = preview.rows.map((staged) => {
    if (!staged.row) return staged;
    const law = areaOfLawsuit({
      court: staged.row.court,
      className: staged.row.class_name,
      kind: staged.row.kind,
      airline: false,
      inss: staged.againstInss,
    });
    const area = law === null ? undefined : own.find((item) => item.lawArea === law);
    if (area) counts.set(area.id, (counts.get(area.id) ?? 0) + 1);
    else unread += 1;
    return { ...staged, row: { ...staged.row, area_id: area?.id ?? fallback } };
  });
  const read = own
    .filter((area) => counts.has(area.id))
    .map((area) => ({ area, lines: counts.get(area.id) ?? 0 }))
    .sort((a, b) => b.lines - a.lines || a.area.name.localeCompare(b.area.name));
  return { preview: { ...preview, rows }, reading: { read, unread } };
}

/** The lines of a spreadsheet as what each would do in OneJur. */
export function buildPortfolioPreview(input: PreviewInput): PortfolioPreview {
  const { table, mapping } = input;
  const cell = (row: string[], field: PortfolioField): string => {
    const column = mapping[field];
    return column === undefined ? "" : (row[column] ?? "").trim();
  };
  const order = resolveDateOrder(table.rows.map((row) => cell(row, "filed_on")));
  const courtOf = new Map(input.courts.map((court) => [`${court.segment}${court.code}`, court.acronym]));
  const seen = new Set<string>();
  const summary: Record<RowAction, number> = { create: 0, exists: 0, duplicate: 0, error: 0 };
  const problems: Partial<Record<RowProblem, number>> = {};
  const count = (problem: RowProblem) => {
    problems[problem] = (problems[problem] ?? 0) + 1;
  };
  const ended = new Map<string, { label: string; lines: number }>();
  const cpfOwners = cpfOwnersOf(table.rows.map((row) => [cell(row, "client_document"), cell(row, "client_name")]));

  const rows = table.rows.map((row, index): StagedRow => {
    const line = table.lines[index] ?? index + 2;
    const typed = cell(row, "cnj");
    const clientName = tidy(cell(row, "client_name"), 160) ?? "";
    const staged = (
      action: RowAction,
      error: RowError | null,
      cnjLabel: string,
      more: Partial<StagedRow> = {},
    ): StagedRow => {
      summary[action] += 1;
      if (error) count(error);
      return { line, action, error, warnings: [], cnjLabel, clientName, againstInss: false, row: null, ...more };
    };

    if (typed === "") return staged("error", "missing_cnj", "");
    if (isImpreciseNumber(typed)) return staged("error", "imprecise_cnj", typed.slice(0, 40));
    const cnj = cnjOf(typed);
    if (!cnj) return staged("error", "invalid_cnj", typed.slice(0, 40));
    const label = formatCnj(cnj) ?? cnj;
    const court = courtOf.get(cnj.slice(13, 16));
    if (!court) return staged("error", "court_not_known", label);
    if (seen.has(cnj)) return staged("duplicate", null, label);
    seen.add(cnj);
    if (input.existing.has(cnj)) return staged("exists", null, label);
    if (clientName.length < 3) return staged("error", "missing_client", label);

    const warnings: RowWarning[] = [];
    const warn = (problem: RowWarning) => {
      warnings.push(problem);
      count(problem);
    };
    // A CPF is kept when it is one; a company's document has no place in a person, and a wrong one is left out.
    const document = onlyDigits(cell(row, "client_document"));
    let cpf: string | null = null;
    if (document.length === 14) warn("company_document");
    else if (document.length > 0) {
      const padded = document.padStart(11, "0");
      if (document.length <= 11 && isValidCpf(padded)) cpf = padded;
      else warn("invalid_cpf");
    }
    // A CPF the file gives people of more than one name is the one most of its lines name: a client of
    // another name goes without it.
    if (cpf !== null) {
      const owner = cpfOwners.get(cpf);
      if (owner !== undefined && !namesMatch(owner, clientName)) {
        warn("cpf_other_name");
        cpf = null;
      }
    }
    const typedDay = cell(row, "filed_on");
    let filedOn = typedDay === "" ? null : parseDateValue(typedDay, order);
    if (typedDay !== "" && filedOn === null) warn("invalid_date");
    if (filedOn !== null && filedOn < input.oldestDay) {
      warn("old_date");
      filedOn = null;
    }
    if (filedOn !== null && filedOn > input.today) {
      warn("future_date");
      filedOn = null;
    }
    const unit = tidy(cell(row, "unit"), 200);
    const kindSaid = plain(`${cell(row, "kind")} ${unit ?? ""}`);
    const status = cell(row, "status");
    const closed = endedBy(status);
    if (closed) {
      const key = plain(status);
      const read = ended.get(key) ?? { label: tidy(status, 80) ?? status, lines: 0 };
      read.lines += 1;
      ended.set(key, read);
    }
    const opponent = tidy(cell(row, "opponent"), 200);
    const notes = [
      input.source ? `Importado de ${input.source}` : "Importado de planilha",
      tidy(cell(row, "folder"), 60) ? `Pasta: ${tidy(cell(row, "folder"), 60)}` : null,
      tidy(cell(row, "responsible"), 120) ? `Responsável: ${tidy(cell(row, "responsible"), 120)}` : null,
      opponent ? `Parte contrária: ${opponent}` : null,
      tidy(cell(row, "claim_value"), 40) ? `Valor da causa: ${tidy(cell(row, "claim_value"), 40)}` : null,
      tidy(status, 80) ? `Situação: ${tidy(status, 80)}` : null,
      tidy(cell(row, "notes"), 600),
    ].filter(Boolean);

    summary.create += 1;
    return {
      line,
      action: "create",
      error: null,
      warnings,
      cnjLabel: label,
      clientName,
      againstInss: opponent !== null && INSS.test(plain(opponent)),
      row: {
        line,
        cnj,
        client_name: clientName,
        cpf,
        // The small-claims court says so in its name; anything else is the common procedure.
        kind: /\bjuizado/.test(kindSaid) || /\bjec\b/.test(kindSaid) ? "juizado" : "comum",
        court,
        unit,
        comarca: tidy(cell(row, "comarca"), 120),
        filed_on: filedOn,
        closed,
        summary: tidy(notes.join(" · "), 1000),
        area_id: null,
        class_name: classOf(cell(row, "kind")),
      },
    };
  });
  const byLines = <T extends { lines: number; label: string }>(a: T, b: T) =>
    b.lines - a.lines || a.label.localeCompare(b.label);
  return { rows, summary, problems, endedStatuses: [...ended.values()].sort(byLines) };
}
