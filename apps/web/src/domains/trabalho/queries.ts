// What the day's screens read (docs/PLANO.md F7): what OneJur did, for the page "Trabalho do OneJur" (the 12 months by
// kind, with the firm's estimates) and for the Hoje (the period's lines and the month's total, from the same summary).
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import { portfolioPageOf, type PortfolioRow, type PortfolioSheet } from "./views/portfolio.ts";
import type { WorkPage } from "./views/work.ts";

export type { WorkKind, WorkPage } from "./views/work.ts";

export async function readWorkPage(claims: Claims): Promise<{ viewer: Viewer; page: WorkPage | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: WorkPage | null }[]>`select api.work_page() as v`] as const,
  );
  return { viewer, page: results[0][0]?.v ?? null };
}

export interface WorkTimeline {
  lines: { kind: string; count: number; last_at: string; first_at: string; case_id: string | null }[];
  acts: number;
  month_total: number;
}

/** What OneJur did since an instant, for the Hoje (TR-005). */
export async function readWorkTimeline(claims: Claims, from: Date): Promise<WorkTimeline | null> {
  const { results } = await read(
    claims,
    (tx) =>
      [tx<{ v: WorkTimeline | null }[]>`select api.work_timeline(${from.toISOString()}::timestamptz) as v`] as const,
  );
  return results[0][0]?.v ?? null;
}

/** The firm's numbers of a period and of the span just before it (TR-003). */
export interface HomeSpan {
  answered: number;
  alone_seconds: number | null;
  team_seconds: number | null;
  meetings: number;
  leads: number;
}

export interface HomeNumbers {
  now: HomeSpan;
  before: HomeSpan;
  team_waiting: number;
}

export async function readHomeNumbers(claims: Claims, from: Date, to: Date): Promise<HomeNumbers | null> {
  const { results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: HomeNumbers | null }[]>`
          select api.home_numbers(${from.toISOString()}::timestamptz, ${to.toISOString()}::timestamptz) as v`,
      ] as const,
  );
  return results[0][0]?.v ?? null;
}

/** The week's deadlines and publications, for who works them (TR-006); null for anyone else. */
export interface HomeWeek {
  deadlines: {
    count: number;
    first: {
      id: string;
      case_id: string;
      case_number: number | null;
      act: string | null;
      title: string;
      urgent_on: string;
      due_on: string | null;
    }[];
  };
  publications: { triaged: number; acks: number };
}

export async function readHomeWeek(claims: Claims): Promise<{ ok: boolean; week: HomeWeek | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: HomeWeek | null }[]>`select api.home_week() as v`] as const,
  );
  return { ok: viewer.ok, week: results[0][0]?.v ?? null };
}

/** The firm's cases for the Hoje (TR-008, TR-009). */
export interface HomeCases {
  any: boolean;
  /** The firm has an area a case can be of: with none, the areas come first. */
  has_area: boolean;
  /**
   * The open cases by where each is, as the control's board reads them (a step of its way, "court", "updating"), in
   * the order of the way.
   */
  stock: { col: string; count: number }[];
  /** The five most recent open cases. */
  latest: {
    id: string;
    number: number;
    col: string;
    opened_at: string;
    area: string | null;
    case_type: string | null;
    is_test: boolean;
    client: string | null;
  }[];
  /** The firm's own modules, each with the area its cases are of (null while it has none). */
  modules: { key: string; name: string; area_id: string | null }[];
  portfolio_brought: boolean;
  /** The person may bring the firm's portfolio (the import's own rule). */
  can_import: boolean;
  /** The home offers the portfolio: the person may, the firm used another system, and brought none yet. */
  portfolio_offer: boolean;
  /** The firm's WhatsApp is linked, as the setup's Canais step reads it. */
  whatsapp: boolean;
}

export async function readHomeCases(claims: Claims): Promise<HomeCases | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: HomeCases | null }[]>`select api.home_cases() as v`] as const,
  );
  return results[0][0]?.v ?? null;
}

/** The person's latest night's summary (TR-002), or null when never asked. */
export interface NightSummary {
  id: string;
  from_at: string;
  asked_at: string;
  state: "asked" | "written" | "failed";
  paragraphs: string[] | null;
  failure: string | null;
  written_at: string | null;
}

export async function readNightSummary(claims: Claims): Promise<NightSummary | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: NightSummary | null }[]>`select api.night_summary_mine() as v`] as const,
  );
  return results[0][0]?.v ?? null;
}

/**
 * A page of one sheet of the whole portfolio this person began (TR-057, TB-060; docs/PLANO.md 4.3: a GET under the
 * session, never an action): the database checks who began it, that they still decide for the firm and that it is
 * within its time; null rows when its answer is not a page.
 */
export async function readPortfolioPage(
  claims: Claims,
  exportId: string,
  sheet: PortfolioSheet,
  offset: number,
): Promise<{ viewer: Viewer; page: { rows: PortfolioRow[]; more: boolean } | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [tx<{ v: unknown }[]>`select api.portfolio_page(${exportId}::bigint, ${sheet}, ${offset}::int) as v`] as const,
  );
  return { viewer, page: portfolioPageOf(results[0][0]?.v) };
}
