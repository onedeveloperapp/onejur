// What the team's part "pessoas" reads (docs/PLANO.md F11; parity TR-059, TR-065, TR-066): the Time with what the page
// asks of who reads and the cost centres a person may be given, and a month of the payroll with its lines, the people
// it misses, who a line may be given to and the months opened. Every read is one transaction through the db module; the
// CPF and the document of the Time only to who manages the team, the payroll only to who reads the books.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type {
  CostCenter,
  PayrollLineRow,
  PayrollMissing,
  PayrollMonthRow,
  PayrollMonthState,
  TeamFrame,
  TimePerson,
} from "./views/pessoas-tipos.ts";

/** The Time: what the page asks of who reads, each person, and the cost centres (empty but for who manages). */
export async function readTime(
  claims: Claims,
): Promise<{ viewer: Viewer; frame: TeamFrame | null; people: TimePerson[]; centers: CostCenter[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<TeamFrame[]>`select * from api.team_frame()`,
        tx<TimePerson[]>`select * from api.team_people()`,
        tx<CostCenter[]>`select * from api.team_cost_centers()`,
      ] as const,
  );
  return { viewer, frame: results[0][0] ?? null, people: [...results[1]], centers: [...results[2]] };
}

/** What the tabs of the Equipe ask of who reads, alone (the payroll's page asks it before the month). */
export async function readTeamFrame(claims: Claims): Promise<{ viewer: Viewer; frame: TeamFrame | null }> {
  const { viewer, results } = await read(claims, (tx) => [tx<TeamFrame[]>`select * from api.team_frame()`] as const);
  return { viewer, frame: results[0][0] ?? null };
}

/** A month of the payroll (its first day), with its lines, who it misses, who a line may be given to, and the months. */
export async function readPayroll(
  claims: Claims,
  month: string,
): Promise<{
  viewer: Viewer;
  frame: TeamFrame | null;
  state: PayrollMonthState | null;
  lines: PayrollLineRow[];
  missing: PayrollMissing[];
  people: { id: string; name: string }[];
  months: PayrollMonthRow[];
}> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<TeamFrame[]>`select * from api.team_frame()`,
        tx<PayrollMonthState[]>`select * from api.payroll_month(${month}::date)`,
        tx<PayrollLineRow[]>`select * from api.payroll_lines(${month}::date)`,
        tx<PayrollMissing[]>`select * from api.payroll_missing(${month}::date)`,
        tx<{ id: string; name: string }[]>`select * from api.payroll_people()`,
        tx<PayrollMonthRow[]>`select * from api.payroll_months()`,
      ] as const,
  );
  return {
    viewer,
    frame: results[0][0] ?? null,
    state: results[1][0] ?? null,
    lines: [...results[2]],
    missing: [...results[3]],
    people: [...results[4]],
    months: [...results[5]],
  };
}
