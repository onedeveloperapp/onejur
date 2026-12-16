// Where the course of a lawsuit is read (parity TB-061; docs/PLANO.md F6): TJGO's Projudi through its public web
// service, for a number of TJGO; elsewhere the aggregator the platform set (ref.settings court_aggregator, D32), with
// its key from the worker's environment. For every firm in production, and outside it for a firm whose simulators the
// operator keeps off (the user, 2026-12-16); a firm on its simulators reads the stand-in, what the test court did with
// a test firm's lawsuit, and never a real court nor aggregator (work/course.ts). Never a lawyer's login: by the number
// alone.
import { EscavadorSource } from "@onejur/courts/providers/escavador";
import { JuditSource } from "@onejur/courts/providers/judit";
import { isTjgoNumber, ProjudiTjgoSource } from "@onejur/courts/providers/projudi";
import type { ProceedingSource } from "@onejur/courts/types";

let projudi: ProjudiTjgoSource | null = null;

/** The real source of a number's course, or null where none reads it. */
export function courseSource(cnj: string, aggregator: string): ProceedingSource | null {
  if (isTjgoNumber(cnj)) {
    projudi ??= new ProjudiTjgoSource();
    return projudi;
  }
  if (aggregator === "escavador" && process.env.ESCAVADOR_API_KEY) {
    return new EscavadorSource({ token: process.env.ESCAVADOR_API_KEY });
  }
  if (aggregator === "judit" && process.env.JUDIT_API_KEY) {
    return new JuditSource({ apiKey: process.env.JUDIT_API_KEY });
  }
  return null;
}

/** Why a reading failed, as the code the database keeps. */
export function courseFailure(thrown: unknown): string {
  const name = thrown instanceof Error ? thrown.name : "";
  if (/Unavailable/u.test(name)) return "source_unavailable";
  if (/Refused/u.test(name)) return "source_refused";
  return "read_failed";
}
