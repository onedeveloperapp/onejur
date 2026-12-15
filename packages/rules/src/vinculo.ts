/**
 * The bond of a person who works in the firm (parity TR-059, TR-062; the canvas of Equipe, the owner, 2026-12-03): a
 * partner and an associate are paid by their share in the books, an employee and an intern by the payroll, a provider
 * through the bills to pay. The bond says where the pay goes; it is never a salary. Stored as these words in
 * `work.team_people.bond` and read by the vacancies too. Pure.
 */

export const TEAM_BONDS = ["socio", "associado", "empregado", "estagiario", "prestador"] as const;
export type TeamBond = (typeof TEAM_BONDS)[number];

export const isTeamBond = (value: unknown): value is TeamBond =>
  typeof value === "string" && (TEAM_BONDS as readonly string[]).includes(value);

/** Where the pay of a bond goes: a share in the books, the payroll, or the bills to pay. */
export type PayWay = "share" | "payroll" | "bills";

export const PAY_WAY: Readonly<Record<TeamBond, PayWay>> = {
  socio: "share",
  associado: "share",
  empregado: "payroll",
  estagiario: "payroll",
  prestador: "bills",
};

/** The bonds the payroll pays: who works under it is looked for in each month's report. */
export const PAYROLL_BONDS: readonly TeamBond[] = TEAM_BONDS.filter((bond) => PAY_WAY[bond] === "payroll");
