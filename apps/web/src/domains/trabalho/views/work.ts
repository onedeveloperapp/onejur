// What OneJur did, by family and month (parity TR-049, TR-050), computed for the page from the month's summary: the
// minutes of each kind are the firm's estimate where it gave one, else OneJur's; hours are acts times minutes; the value
// of the hours exists only where who decides gave the cost of an hour. Pure.

export const FAMILIES = [
  "atendimento",
  "documentos",
  "relato",
  "acoes",
  "pecas",
  "protocolo",
  "tribunal",
  "prazos",
  "avisos",
  "biblioteca",
  "financeiro",
  "escritorio",
] as const;
export type Family = (typeof FAMILIES)[number];

export interface WorkKind {
  kind: string;
  family: Family;
  position: number;
  decision: string | null;
  default_minutes: number;
  firm_minutes: number | null;
  acts: number[];
  assisted: number[];
  tests: number[];
}

export interface WorkPage {
  months: string[];
  /** The first day of the month of Brasília the firm came in: nothing before it is counted, nor drawn. */
  since?: string | null;
  decides: boolean;
  cost_cents: number | null;
  kinds: WorkKind[];
}

export const minutesOf = (kind: WorkKind): number => Number(kind.firm_minutes ?? kind.default_minutes);

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

export interface FamilyRow {
  family: Family;
  /** Acts OneJur did alone and that stayed, month by month. */
  acts: number[];
  /** Minutes a person would take for them, month by month. */
  minutes: number[];
  kinds: { kind: WorkKind; acts: number[]; minutes: number[] }[];
}

/** The families with something done in the 12 months, in their order, each kind with acts in its own position. */
export function familyRows(page: WorkPage): FamilyRow[] {
  const width = page.months.length;
  return FAMILIES.flatMap((family) => {
    const kinds = page.kinds
      .filter((kind) => kind.family === family && sum(kind.acts) > 0)
      .sort((a, b) => a.position - b.position || a.kind.localeCompare(b.kind))
      .map((kind) => ({ kind, acts: kind.acts, minutes: kind.acts.map((acts) => acts * minutesOf(kind)) }));
    if (kinds.length === 0) return [];
    const column = (pick: (row: (typeof kinds)[number]) => number[]) =>
      Array.from({ length: width }, (_, index) => sum(kinds.map((row) => pick(row)[index] ?? 0)));
    return [{ family, acts: column((row) => row.acts), minutes: column((row) => row.minutes), kinds }];
  });
}

export interface WorkTotals {
  acts: number[];
  minutes: number[];
  assisted: number[];
  tests: number[];
  /** The value of the hours in cents, month by month, only where the cost of an hour is known. */
  cents: number[] | null;
}

export function workTotals(page: WorkPage): WorkTotals {
  const width = page.months.length;
  const column = (pick: (kind: WorkKind) => number[], weight: (kind: WorkKind) => number = () => 1) =>
    Array.from({ length: width }, (_, index) => sum(page.kinds.map((kind) => (pick(kind)[index] ?? 0) * weight(kind))));
  const minutes = column((kind) => kind.acts, minutesOf);
  return {
    acts: column((kind) => kind.acts),
    minutes,
    assisted: column((kind) => kind.assisted),
    tests: column((kind) => kind.tests),
    cents: page.cost_cents === null ? null : minutes.map((value) => Math.round((value / 60) * (page.cost_cents ?? 0))),
  };
}

/** Hours as a person reads them: whole hours past ten, one decimal under. */
export function hoursSaid(minutes: number): string {
  const hours = minutes / 60;
  return hours >= 10
    ? String(Math.round(hours))
    : hours.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

/** The spreadsheet of the 12 months (TR-049): a line per kind with acts, then the totals; ";" as Brazil's sheets read. */
export function workSheet(page: WorkPage, label: (kind: string) => string, header: readonly string[]): string {
  const cell = (value: string | number) => {
    const text = String(value);
    return /[";\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
  };
  const lines = [[...header, ...page.months.map((month) => month.slice(0, 7))].map(cell).join(";")];
  for (const row of familyRows(page)) {
    for (const item of row.kinds) {
      lines.push([label(item.kind.kind), minutesOf(item.kind), ...item.acts].map(cell).join(";"));
    }
  }
  return `${lines.join("\n")}\n`;
}
