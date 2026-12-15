// What the team's part "vagas" reads (docs/PLANO.md F11; parity TR-067 to TR-071): the vacancies a person sees with the
// board of the one chosen, the talent bank and the panel's choices for who manages the selection, one candidate for
// their panel, whether a person sees the hiring at all (the tab Vagas), and a vacancy's public page by its token. Every
// read is one transaction through the db module, under the policies of who sees a vacancy.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";
import type {
  BankRow,
  CandidateCard,
  CandidateDetail,
  HiringChoices,
  HiringSeen,
  VacancyPage,
  VacancyRow,
} from "./views/vagas-tipos.ts";
import type { TeamFrame } from "./views/pessoas-tipos.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/u;
const NOBODY: HiringSeen = { manages: false, interviews: 0 };

export interface HiringRead {
  viewer: Viewer;
  seen: HiringSeen;
  /** The open ones first, then the drafts, then the closed (api.vacancies). */
  vacancies: VacancyRow[];
  /** The vacancy the page shows: the one asked when the person sees it, else the first of the list. */
  chosen: VacancyRow | null;
  /** The chosen one's board, in the order of arrival. */
  candidates: CandidateCard[];
  /** The talent bank and the panel's choices, for who manages the selection; empty to an interviewer. */
  bank: BankRow[];
  choices: HiringChoices;
  /** The frame of the Equipe (its tabs), the part of the people's (api.team_frame). */
  frame: TeamFrame | null;
}

function choicesOf(rows: readonly { kind: string; id: string; name: string }[]): HiringChoices {
  return {
    people: rows.filter((row) => row.kind === "person").map(({ id, name }) => ({ id, name })),
    costCenters: rows.filter((row) => row.kind === "cost_center").map(({ id, name }) => ({ id, name })),
  };
}

/**
 * The page /equipe/vagas, in one transaction: what the person sees of the hiring, the vacancies, the board of the
 * chosen one (chosen in the database by the same rule as here), the talent bank and the panel's choices.
 */
export async function readHiring(claims: Claims, asked: string | null): Promise<HiringRead> {
  const want = asked && UUID.test(asked) ? asked : null;
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<HiringSeen[]>`select * from api.hiring_seen()`,
        tx<VacancyRow[]>`select * from api.vacancies()`,
        tx<CandidateCard[]>`
          with v as (select x.id, row_number() over () as n from api.vacancies() x),
          pick as (select v.id from v order by (v.id is not distinct from ${want}::uuid) desc, v.n limit 1)
          select c.* from pick, api.vacancy_candidates(pick.id) c`,
        tx<BankRow[]>`select * from api.talent_bank()`,
        tx<{ kind: string; id: string; name: string }[]>`select * from api.hiring_choices()`,
        tx<TeamFrame[]>`select * from api.team_frame()`,
      ] as const,
  );
  const vacancies = [...results[1]];
  const chosen = (want ? vacancies.find((v) => v.id === want) : undefined) ?? vacancies[0] ?? null;
  return {
    viewer,
    seen: results[0][0] ?? NOBODY,
    vacancies,
    chosen,
    candidates: chosen ? [...results[2]] : [],
    bank: [...results[3]],
    choices: choicesOf(results[4]),
    frame: results[5][0] ?? null,
  };
}

/** Whether the person sees the hiring (the tab Vagas of /equipe): who manages the selection or interviews. */
export async function readHiringSeen(claims: Claims): Promise<{ viewer: Viewer; seen: HiringSeen }> {
  const { viewer, results } = await read(claims, (tx) => [tx<HiringSeen[]>`select * from api.hiring_seen()`] as const);
  return { viewer, seen: results[0][0] ?? NOBODY };
}

/** One candidate for their panel, to who sees their vacancy; null when the person does not see them. */
export async function readCandidate(
  claims: Claims,
  id: string,
): Promise<{ viewer: Viewer; seen: HiringSeen; candidate: CandidateDetail | null }> {
  const known = UUID.test(id) ? id : null;
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<HiringSeen[]>`select * from api.hiring_seen()`,
        tx<CandidateDetail[]>`select * from api.candidate_detail(${known}::uuid)`,
      ] as const,
  );
  return { viewer, seen: results[0][0] ?? NOBODY, candidate: results[1][0] ?? null };
}

/**
 * A vacancy's public page by its token (TR-068; docs/PLANO.md 4.3: one read, the token resolved once), read by the
 * app's server role, never a session.
 */
export async function readVacancyPage(token: string): Promise<VacancyPage> {
  if (!TOKEN.test(token)) return { state: "none" };
  const rows = await asServer((tx) => tx<{ v: VacancyPage }[]>`select api.vacancy_link_view(${token}) as v`);
  return rows[0]?.v ?? { state: "none" };
}
