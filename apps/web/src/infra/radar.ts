// The public counts of the Radar (parity MK-068; @onejur/radar): the bar's table of lawyers per seccional and the
// IBGE's estimate of each municipality's population. Platform work, of no firm: outside production the stand-in where
// the environment offers it (RADAR_FAKE=1), with invented counts, and the real sources elsewhere, as in production.
// The seam tests put their own.
import { FakeBarSource, FakePopulationSource } from "@onejur/radar/fake";
import { IbgePopulationSource } from "@onejur/radar/providers/ibge";
import { OabBarSource } from "@onejur/radar/providers/oab";
import { type BarSource, type PopulationSource, UF_OF_CODE, UFS } from "@onejur/radar/types";
import { standIn } from "./stand-in.ts";

export interface RadarSources {
  bar: BarSource;
  population: PopulationSource;
}

let real: RadarSources | null = null;
let replaced: RadarSources | null = null;

/** Invented counts, one of each state and one municipality each, the same on every reading. */
function invented(): RadarSources {
  const codeOf = Object.fromEntries(Object.entries(UF_OF_CODE).map(([code, uf]) => [uf, code]));
  return {
    bar: new FakeBarSource(
      UFS.map((uf, index) => {
        const lawyers = 2000 + index * 1500;
        return { uf, lawyers, interns: 10, supplementary: 100, foreignConsultants: 0, total: lawyers + 110 };
      }),
    ),
    population: new FakePopulationSource(
      2099,
      UFS.map((uf, index) => ({
        ibgeCode: Number(`${codeOf[uf]}00001`),
        uf,
        municipality: `Cidade Inventada ${uf}`,
        population: 900_000 + index * 450_000,
      })),
    ),
  };
}

export function radarSources(): RadarSources {
  if (replaced) return replaced;
  if (standIn("RADAR_FAKE")) return invented();
  real ??= { bar: new OabBarSource(), population: new IbgePopulationSource() };
  return real;
}

/** Only the seam tests put sources of their own; null goes back to the environment's. */
export function replaceRadarSources(next: RadarSources | null): void {
  replaced = next;
}
