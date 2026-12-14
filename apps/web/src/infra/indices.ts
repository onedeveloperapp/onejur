// The monthly rates a judgment is updated by (parity TB-067): the Banco Central's series (SGS 433, the IPCA, and 4390,
// the Selic) in production; outside it, the stand-in (INDICES_FAKE=1), with even invented rates, so a walk shows an
// amount and the Banco Central is never asked from a development machine.
import { FakeIndexSource } from "@onejur/indices/fake";
import { BcbIndexSource } from "@onejur/indices/providers/bcb";
import type { IndexSource } from "@onejur/indices/types";
import { isProduction, standIn } from "./stand-in.ts";

let real: IndexSource | null = null;

/** The even invented months of the stand-in, from 2020 to this month. */
function invented(rate: number): Record<string, number> {
  const out: Record<string, number> = {};
  const now = new Date();
  for (let year = 2020; year <= now.getUTCFullYear(); year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      if (year === now.getUTCFullYear() && month > now.getUTCMonth() + 1) break;
      out[`${year}-${String(month).padStart(2, "0")}`] = rate;
    }
  }
  return out;
}

/** The source of the rates, or null where none is read (outside production with no stand-in). */
export function indexSource(): IndexSource | null {
  if (isProduction()) {
    real ??= new BcbIndexSource();
    return real;
  }
  return standIn("INDICES_FAKE") ? new FakeIndexSource({ ipca: invented(0.4), selic: invented(0.9) }) : null;
}
