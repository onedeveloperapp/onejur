// The Segments' own words and shapes (docs/PLANO.md F12; parity MK-029 to MK-031), pure, read by the page, its
// islands and the routes alike: the filters a segment holds, as the database's rule reads them
// (private.segment_filters_ok), the columns a spreadsheet may take, and the page's address. The database checks it all
// again; these only keep the screen from asking what it would refuse.

/** The one channel of the Funil, in the order the panel offers it; the agency only in a module's area (MK-006). */
export const SEGMENT_ORIGINS = ["returning_client", "ads", "site", "referral", "organic", "other", "agency"] as const;
export type SegmentOrigin = (typeof SEGMENT_ORIGINS)[number];

/** What a lawsuit came to, as the rules of the outcome read it (F6). */
export const SEGMENT_OUTCOMES = ["procedente", "parcial", "improcedente", "acordo"] as const;
export type SegmentOutcome = (typeof SEGMENT_OUTCOMES)[number];

/** The columns a spreadsheet of marketing may take, in the order the panel offers them (MK-031). */
export const SEGMENT_COLUMNS = [
  "nome",
  "primeiro_nome",
  "email",
  "telefone",
  "cidade",
  "uf",
  "idade",
  "profissao",
  "origem",
  "area",
  "tipo_caso",
  "resultado",
] as const;
export type SegmentColumn = (typeof SEGMENT_COLUMNS)[number];

/** The columns chosen when the panel opens: what a tool of marketing asks first. */
export const DEFAULT_COLUMNS: readonly SegmentColumn[] = ["nome", "primeiro_nome", "email", "telefone", "cidade", "uf"];

/** The database's limits (mkt.segments, private.segment_filters_ok), said once for the forms and the schemas. */
export const SEGMENT_LIMITS = {
  name: { min: 3, max: 80 },
  reason: { min: 3, max: 300 },
  age: { min: 18, max: 120 },
  cities: 50,
  ufs: 27,
  professions: 50,
  caseTypes: 50,
} as const;

/** A segment's filters: the area first (none for every area), then each optional filter. */
export interface SegmentFilters {
  area?: string | null;
  case_types?: string[];
  origins?: SegmentOrigin[];
  age_min?: number | null;
  age_max?: number | null;
  outcomes?: SegmentOutcome[];
  active?: boolean | null;
  cities?: string[];
  ufs?: string[];
  professions?: string[];
}

/** An area as the panel offers it: the firm's own (with its script's kinds of case) or a module's. */
export interface SegmentArea {
  id: string;
  name: string;
  own: boolean;
  types: { key: string; name: string }[];
}

const LISTS = ["case_types", "origins", "outcomes", "cities", "ufs", "professions"] as const;

/** The filters as they are kept: no empty list, no blank value, the area only when there is one. */
export function cleanFilters(filters: SegmentFilters): SegmentFilters {
  const out: SegmentFilters = {};
  if (filters.area) out.area = filters.area;
  for (const key of LISTS) {
    const list = (filters[key] ?? []).map((value) => value.trim()).filter(Boolean);
    if (list.length > 0) (out as Record<string, string[]>)[key] = [...new Set(list)];
  }
  if (typeof filters.age_min === "number") out.age_min = filters.age_min;
  if (typeof filters.age_max === "number") out.age_max = filters.age_max;
  if (typeof filters.active === "boolean") out.active = filters.active;
  return out;
}

/** How many filters a segment holds, the area apart and the ages as one: the line of the list says it. */
export function filtersCount(filters: SegmentFilters): number {
  const clean = cleanFilters(filters);
  const lists = LISTS.filter((key) => clean[key] !== undefined).length;
  const ages = clean.age_min !== undefined || clean.age_max !== undefined ? 1 : 0;
  return lists + ages + (clean.active !== undefined ? 1 : 0);
}

/**
 * The filters an area takes (MK-029): the kinds of case only in an area of the firm's own, and of that area's script;
 * the agency only in a module's area. Changing the area drops what the new one does not take.
 */
export function filtersForArea(filters: SegmentFilters, area: SegmentArea | null): SegmentFilters {
  const next: SegmentFilters = { ...filters, area: area?.id ?? null };
  const kinds = new Set(area?.own ? area.types.map((type) => type.key) : []);
  next.case_types = (filters.case_types ?? []).filter((key) => kinds.has(key));
  if (!area || area.own) next.origins = (filters.origins ?? []).filter((origin) => origin !== "agency");
  return next;
}

/** The origins an area offers: the agency only in a module's area. */
export function originsFor(area: SegmentArea | null): readonly SegmentOrigin[] {
  return area && !area.own ? SEGMENT_ORIGINS : SEGMENT_ORIGINS.filter((origin) => origin !== "agency");
}

/** What is wrong with the filters typed, before the database is asked: the ages, from 18 to 120, the least first. */
export function filtersProblem(filters: SegmentFilters): "age_range" | null {
  const { min, max } = SEGMENT_LIMITS.age;
  const ages = [filters.age_min, filters.age_max].filter((age): age is number => typeof age === "number");
  if (ages.some((age) => !Number.isInteger(age) || age < min || age > max)) return "age_range";
  if (typeof filters.age_min === "number" && typeof filters.age_max === "number" && filters.age_min > filters.age_max) {
    return "age_range";
  }
  return null;
}

/** A filter read from what the database kept, anything of another shape left out. */
export function filtersOf(value: unknown): SegmentFilters {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const list = (key: string) =>
    Array.isArray(raw[key]) ? (raw[key] as unknown[]).filter((item): item is string => typeof item === "string") : [];
  const age = (key: string) => (typeof raw[key] === "number" ? (raw[key] as number) : null);
  return cleanFilters({
    area: typeof raw.area === "string" ? raw.area : null,
    case_types: list("case_types"),
    origins: list("origins").filter((origin): origin is SegmentOrigin =>
      (SEGMENT_ORIGINS as readonly string[]).includes(origin),
    ),
    outcomes: list("outcomes").filter((outcome): outcome is SegmentOutcome =>
      (SEGMENT_OUTCOMES as readonly string[]).includes(outcome),
    ),
    cities: list("cities"),
    ufs: list("ufs"),
    professions: list("professions"),
    age_min: age("age_min"),
    age_max: age("age_max"),
    active: typeof raw.active === "boolean" ? raw.active : null,
  });
}

/** The columns asked, each once, in the order asked, only those a spreadsheet takes. */
export function chosenColumns(asked: readonly string[]): SegmentColumn[] {
  const known = new Set<string>(SEGMENT_COLUMNS);
  return [...new Set(asked)].filter((column): column is SegmentColumn => known.has(column));
}

/** The name of the spreadsheet: the segment's name with no accents nor marks, cut at 40, and the day. */
export function segmentFileName(name: string, day: string): string {
  const plain = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  const cut = plain.length > 40 ? plain.slice(0, 40).replace(/-[^-]*$/u, "") : plain;
  return `segmento-${cut || "pessoas"}-${day}.xlsx`;
}

/** What the Segments page's address holds: a segment's panel (`novo` for a new one), an export's, the term's. */
export interface SegmentsAddress {
  segment: string | null;
  export: string | null;
  term: boolean;
  /** The Funil's area and month, kept for the tabs. */
  area: string | null;
  month: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;
const one = (value: string | string[] | undefined): string | null =>
  typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? null) : null;

/** The address read from the page's search, anything malformed left out. */
export function segmentsAddressOf(params: Readonly<Record<string, string | string[] | undefined>>): SegmentsAddress {
  const segment = one(params.segmento);
  const exported = one(params.exportar);
  const area = one(params.area);
  const month = one(params.mes);
  return {
    segment: segment === "novo" || (segment && UUID.test(segment)) ? segment : null,
    export: exported && UUID.test(exported) ? exported : null,
    term: one(params.termo) === "1",
    area: area && UUID.test(area) ? area : null,
    month: month && MONTH.test(month) ? month : null,
  };
}

/** The page's address with a change: one panel at a time, the Funil's area and month kept. */
export function segmentsHref(address: SegmentsAddress, change: Partial<SegmentsAddress> = {}): string {
  const next = { ...address, ...change };
  const params = new URLSearchParams();
  if (next.area) params.set("area", next.area);
  if (next.month) params.set("mes", next.month);
  if (next.segment) params.set("segmento", next.segment);
  else if (next.export) params.set("exportar", next.export);
  else if (next.term) params.set("termo", "1");
  const query = params.toString();
  return query ? `/marketing/segmentos?${query}` : "/marketing/segmentos";
}

/**
 * The cells of the spreadsheet (MK-031), a row per person in the columns' order: a list joined by commas, the
 * channels and the outcomes in words (an agency, only ever in a module's segment, as "Agência"), the age a number.
 */
export function segmentCells(
  columns: readonly string[],
  rows: readonly Readonly<Record<string, string | number | string[] | null>>[],
  say: (key: string) => string,
): (string | number | null)[][] {
  const word = (column: string, value: string) =>
    column === "origem"
      ? say(value === "agency" ? "segorigin.agency" : `origin.${value}`) || value
      : column === "resultado"
        ? say(`outcome.${value}`) || value
        : value;
  return rows.map((row) =>
    columns.map((column) => {
      const value = row[column];
      if (value === null || value === undefined) return null;
      if (Array.isArray(value)) {
        const list = [...new Set(value.map((one) => word(column, one)))];
        return list.length > 0 ? list.join(", ") : null;
      }
      return value;
    }),
  );
}
