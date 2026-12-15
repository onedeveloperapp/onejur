// The copies' reads (parity OP-033, OP-034; operador-plataforma 1.I): in the operator's transaction, through admin,
// which refuses anyone who is not an operator at aal2. Sizes, hashes, codes and counts; never a person's data.
import { operatorRead, type Claims, type Viewer } from "../../infra/db.ts";
import type { BackupsConsole } from "./views/report.ts";

/** The copies' console: the last runs of each kind, the last drills, the queue and the copies' process. */
export async function readBackups(claims: Claims): Promise<{ viewer: Viewer; copias: BackupsConsole }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ copias: BackupsConsole }[]>`select admin.backups() as copias`] as const,
  );
  const copias = results[0][0]?.copias;
  if (!copias) throw new Error("backups_missing");
  return { viewer, copias };
}
