// What the firm's management reads (docs/PLANO.md F11; parity TR-051, TR-052, TR-054 to TR-056, TR-080): the one set
// behind the numbers and the margins of the cases, the control of the cases with its counts, board and goals, the
// goals' page, the weekly summary in the person's settings and its stop link. Each part of a screen is one read,
// pipelined in the request's one transaction with the viewer; the grouping runs on the server (views/numeros.ts).
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";
import type { BoardAge, CaseCut } from "./views/controle.ts";
import { closingGoalsOf, type ClosingGoals } from "./views/metas.ts";
import { readLawsuitRows, readMargins, type LawsuitRow, type Margin } from "./views/numeros.ts";
import { readWeekFacts, type WeekFacts } from "./views/resumo.ts";

/** The numbers' set as the page reads it; null when the numbers are not who reads' (or the read said nothing). */
export interface NumbersRead {
  testsCounted: boolean;
  hasReal: boolean;
  testCases: number;
  rows: LawsuitRow[];
}

/** The firm's numbers (TR-051) and, to who reads the books, the margin of each case (TR-052). */
export async function readNumbers(
  claims: Claims,
  q: { tests: boolean },
): Promise<{ viewer: Viewer; numbers: NumbersRead | null; margins: Margin[] | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: Record<string, unknown> | null }[]>`select api.gestao_numbers(${q.tests}) as v`,
        tx<{ v: unknown }[]>`select api.gestao_margins(${q.tests}) as v`,
      ] as const,
  );
  const raw = results[0][0]?.v ?? null;
  const numbers = raw
    ? {
        testsCounted: raw.tests_counted === true,
        hasReal: raw.has_real === true,
        testCases: Number(raw.test_cases ?? 0),
        rows: readLawsuitRows(raw.rows),
      }
    : null;
  return { viewer, numbers, margins: readMargins(results[1][0]?.v ?? null) };
}

/** The list's counts of /casos, under a cut: what the month's numbers and with whom the cases are say. */
export interface ListCounts {
  abertos: number;
  escritorio: number;
  cliente: number;
  tribunal: number;
  ajuizados_mes: number;
  encerrados_mes: number;
  abertos_antes: number;
  ajuizados_antes: number;
  encerrados_antes: number;
}

export interface BoardCardRow {
  id: string;
  number: number;
  col: string;
  since: string | null;
  is_test: boolean;
  people: string | null;
  /** Who has the case now, by the rule of the case's top: client, firm, platform, court (null while it is written). */
  holder: "client" | "firm" | "platform" | "court" | "closed" | null;
}

export interface BoardRead {
  testsCounted: boolean;
  hasReal: boolean;
  /** The firm runs on its simulators (the user, 2026-12-16): its courts are the test court's. */
  standIns: boolean;
  testCases: number;
  limits: unknown;
  ages: BoardAge[];
  cards: BoardCardRow[];
  areas: { area_id: string; name: string; n: number }[];
}

export interface ControlRead {
  board: BoardRead | null;
  list: ListCounts | null;
  counts: Record<string, number> | null;
  goals: ClosingGoals | null;
}

const LIST_KEYS = [
  "abertos",
  "escritorio",
  "cliente",
  "tribunal",
  "ajuizados_mes",
  "encerrados_mes",
  "abertos_antes",
  "ajuizados_antes",
  "encerrados_antes",
] as const;

/**
 * The control of the cases (TR-054, TR-055): the board's stock, the list's own counts and the control's own cuts,
 * each under the cut of who is counted (api.gestao_tests_cut: the test cases only while the firm has no real case, or
 * when asked), and the goals. The cuts come without that part: the database joins it, as the page joins it to each
 * link, from the board's answer.
 */
export async function readControl(
  claims: Claims,
  q: { area: string | null; tests: boolean; more: string | null; cuts: Record<string, CaseCut> },
): Promise<{ viewer: Viewer; control: ControlRead }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: Record<string, unknown> | null }[]>`
          select api.gestao_control_board(${q.area}::uuid, ${q.tests}, ${q.more}) as v`,
        tx<Record<string, string>[]>`
          select * from api.cases_counts(${q.area}::uuid, null, api.gestao_tests_cut(${q.tests}))`,
        tx<{ v: Record<string, number> | null }[]>`
          select api.gestao_control_counts(${q.area}::uuid, ${q.tests}, ${tx.json(q.cuts)}::jsonb) as v`,
        tx<{ v: unknown }[]>`select api.gestao_goals() as v`,
      ] as const,
  );
  const rawBoard = results[0][0]?.v ?? null;
  const board: BoardRead | null = rawBoard
    ? {
        testsCounted: rawBoard.tests_counted === true,
        hasReal: rawBoard.has_real === true,
        standIns: rawBoard.stand_ins === true,
        testCases: Number(rawBoard.test_cases ?? 0),
        limits: rawBoard.limits ?? null,
        ages: Array.isArray(rawBoard.ages) ? (rawBoard.ages as BoardAge[]) : [],
        cards: Array.isArray(rawBoard.cards) ? (rawBoard.cards as BoardCardRow[]) : [],
        areas: Array.isArray(rawBoard.areas) ? (rawBoard.areas as BoardRead["areas"]) : [],
      }
    : null;
  const listRow = results[1][0];
  const list =
    board && listRow
      ? (Object.fromEntries(LIST_KEYS.map((key) => [key, Number(listRow[key] ?? 0)])) as unknown as ListCounts)
      : null;
  return {
    viewer,
    control: {
      board,
      list,
      counts: board ? (results[2][0]?.v ?? null) : null,
      goals: closingGoalsOf(results[3][0]?.v ?? null),
    },
  };
}

/** The firm's closing goals (TR-056), with its areas and their kinds of case for the panel. */
export async function readGoals(claims: Claims): Promise<{ viewer: Viewer; goals: ClosingGoals | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.gestao_goals() as v`] as const,
  );
  return { viewer, goals: closingGoalsOf(results[0][0]?.v ?? null) };
}

/** The weekly summary in the person's settings (TR-080): whether it goes and last week's numbers; null when not theirs. */
export async function readWeeklyDigest(
  claims: Claims,
): Promise<{ viewer: Viewer; digest: { on: boolean; facts: WeekFacts | null } | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: { on: boolean; facts: unknown } | null }[]>`select api.weekly_digest_mine() as v`] as const,
  );
  const raw = results[0][0]?.v ?? null;
  return { viewer, digest: raw ? { on: raw.on !== false, facts: readWeekFacts(raw.facts) } : null };
}

/** The summary's stop link (TR-080), read by the server's own role: whether it opens and whether it is stopped. */
export async function readDigestStopLink(token: string): Promise<{ stopped: boolean } | null> {
  return asServer(async (tx) => {
    const [row] = await tx<{ v: { stopped: boolean } | null }[]>`select api.weekly_digest_link(${token}) as v`;
    return row?.v ?? null;
  });
}
