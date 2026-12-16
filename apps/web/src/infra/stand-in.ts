// The development stand-ins (docs/PLANO.md section 2): a variable set to "1" (AI_FAKE_PROVIDER, WHATSAPP_SIMULATOR,
// CALENDAR_FAKE and the others) offers a vendor's stand-in in this environment, and production never honours one,
// whatever its environment says. Production is the Vercel deployment of production, or the worker of the production
// environment on the VPS (DEPLOY_ENV=prod in its compose file).
//
// Whose work a stand-in takes (the user, 2026-12-16: "simulador só quando pelo superadmin for habilitado"): a firm's,
// only while the operator keeps its simulators on (core.firms.stand_ins_since, in the firm's dossier); then the firm
// runs as every firm ran outside production before, each stand-in the environment offers in its vendor's place and a
// vendor with none there off. Every other firm reaches the real vendors outside production too, exactly as in
// production, so what works can be seen working. Work of no firm (the DJEN's watch, the monthly rates, the AI's
// provider check) takes the stand-in where the environment offers one, and the vendor elsewhere.
import type { Sql, TransactionSql } from "postgres";

export function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.DEPLOY_ENV === "prod";
}

/** Whether the stand-in named by `variable` is offered here. */
export function standIn(variable: string): boolean {
  return !isProduction() && process.env[variable]?.trim() === "1";
}

/**
 * Whether a firm's work takes the stand-in named by `variable`: offered here, and the firm on its simulators (the
 * operator's switch, as the database says it: `simulated`).
 */
export function firmStandIn(variable: string, simulated: boolean): boolean {
  return simulated && standIn(variable);
}

/**
 * Whether a firm runs as it ran outside production before: its simulators on, never in production. False, the firm
 * reaches each real vendor as in production.
 */
export function onStandIns(simulated: boolean): boolean {
  return simulated && !isProduction();
}

/**
 * Whether the firm of a piece of the worker's work runs on the simulators (worker.firm_stand_ins): never in production,
 * where no statement is spent on it, nor for work of no firm.
 */
export async function firmSimulated(sql: Sql | TransactionSql, orgId: string | null | undefined): Promise<boolean> {
  if (isProduction() || !orgId) return false;
  const [row] = await sql<{ on: boolean }[]>`select worker.firm_stand_ins(${orgId}::uuid) as on`;
  return row?.on === true;
}
