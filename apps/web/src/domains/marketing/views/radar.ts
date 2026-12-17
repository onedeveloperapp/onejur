// The Radar geral (parity MK-067; the canvas "Radar", the owner on 2026-12-06), as pure rules: the answer of
// api.radar_states read as nothing more than it may be, the numbers of a state or of the country, and the bands a map
// paints. Counts only, never a person; a state with no population read says so, never a ratio of nothing.
import { isUf, type Uf } from "@onejur/fields";

/** One state: the bar's lawyers of its latest day and the IBGE's people of its latest year (null when not read). */
export interface RadarState {
  uf: Uf;
  lawyers: number;
  population: number | null;
}

export interface RadarStates {
  countedOn: string | null;
  year: number | null;
  states: RadarState[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/** A state's abbreviation as an address carries it: one of the 27, nothing else. */
export const radarUfOf = (value: unknown): Uf | null => {
  const uf = typeof value === "string" ? value.toUpperCase() : null;
  return isUf(uf) ? uf : null;
};

/** `api.radar_states()` read as the screen draws it; null when the answer is not one. */
export function radarStatesOf(value: unknown): RadarStates | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.states)) return null;
  const states: RadarState[] = [];
  for (const entry of raw.states) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const uf = radarUfOf(row.uf);
    const lawyers = count(row.lawyers);
    if (!uf || lawyers === null || states.some((state) => state.uf === uf)) continue;
    const population = count(row.population);
    states.push({ uf, lawyers, population: population && population > 0 ? population : null });
  }
  return {
    countedOn: typeof raw.counted_on === "string" && DAY.test(raw.counted_on) ? raw.counted_on : null,
    year: count(raw.year),
    states,
  };
}

/** Lawyers for every 100 thousand people, whole; null without the people. */
export const per100k = (lawyers: number, population: number | null): number | null =>
  population && population > 0 ? Math.round((lawyers * 100_000) / population) : null;

/** People for each lawyer, whole; null without either. */
export const peoplePerLawyer = (lawyers: number, population: number | null): number | null =>
  population && population > 0 && lawyers > 0 ? Math.round(population / lawyers) : null;

export interface RadarTotals {
  lawyers: number;
  population: number | null;
  per100k: number | null;
  peoplePerLawyer: number | null;
}

/**
 * The numbers of one state, or of the country when none is chosen: its lawyers, and its people only when every state
 * summed has them, so a ratio never leaves a state out in silence. Null when the state was not counted.
 */
export function radarTotals(states: readonly RadarState[], uf: Uf | null): RadarTotals | null {
  const chosen = uf ? states.filter((state) => state.uf === uf) : states;
  if (chosen.length === 0) return null;
  const lawyers = chosen.reduce((sum, state) => sum + state.lawyers, 0);
  const population = chosen.every((state) => state.population !== null)
    ? chosen.reduce((sum, state) => sum + (state.population ?? 0), 0)
    : null;
  return {
    lawyers,
    population,
    per100k: per100k(lawyers, population),
    peoplePerLawyer: peoplePerLawyer(lawyers, population),
  };
}

export type RadarRow = RadarState & { per100k: number | null };

/** The states by lawyers for every 100 thousand people, most first; a state without its people last, by name order. */
export function statesByDensity(states: readonly RadarState[]): RadarRow[] {
  return states
    .map((state) => ({ ...state, per100k: per100k(state.lawyers, state.population) }))
    .sort((a, b) => (b.per100k ?? -1) - (a.per100k ?? -1) || a.uf.localeCompare(b.uf));
}

/**
 * Where a map's colours change: breaks that split the values into `classes` bands of about as many states each, each
 * rounded down to `step` so the legend reads in round numbers. A break that would leave a band empty, or repeat the one
 * before, is left out, so a map of few or alike values has fewer bands, never an empty one.
 */
export function bandsOf(values: readonly number[], classes: number, step: number): number[] {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length < 2 || classes < 2) return [];
  const breaks: number[] = [];
  for (let band = 1; band < classes; band += 1) {
    const at = sorted[Math.floor((band * sorted.length) / classes)] ?? 0;
    const edge = Math.floor(at / step) * step;
    const first = sorted[0] ?? 0;
    const last = sorted[sorted.length - 1] ?? 0;
    if (edge <= first) continue;
    if (breaks.length > 0 && edge <= (breaks[breaks.length - 1] ?? 0)) continue;
    if (edge > last) continue;
    breaks.push(edge);
  }
  return breaks;
}

/** The band of a value: 0 below the first break, one more past each break. */
export const bandOf = (value: number, breaks: readonly number[]): number =>
  breaks.reduce((band, edge) => (value >= edge ? band + 1 : band), 0);

/** Each band's ends, whole numbers, for its legend: up to the first break, between two, from the last on. */
export function bandRanges(breaks: readonly number[]): { from: number | null; to: number | null }[] {
  const ranges: { from: number | null; to: number | null }[] = [];
  for (let band = 0; band <= breaks.length; band += 1) {
    ranges.push({
      from: band === 0 ? null : (breaks[band - 1] ?? null),
      to: band === breaks.length ? null : (breaks[band] ?? 0) - 1,
    });
  }
  return ranges;
}

/**
 * The shade of a band on a ramp of `shades` steps, light to dark: the darkest is always the top band, so a map of fewer
 * bands loses its lightest shades.
 */
export const shadeOf = (band: number, bands: number, shades: number): number =>
  Math.max(0, Math.min(shades - 1, band + (shades - bands)));

/** A day as a person reads it ("2026-12-03" gives "03/12/2026"). */
export const radarDay = (day: string | null): string | null => (day ? day.split("-").reverse().join("/") : null);

/** The shades of the map's ramp: five, light to dark (the kit's MAP_SHADES). */
export const RADAR_SHADES = 5;

export interface RadarView {
  /** The numbers of the chosen state, or of the country; null when that state was not counted. */
  totals: RadarTotals | null;
  /** The states from the most lawyers per 100 thousand people. */
  rows: RadarRow[];
  /** Each state's shade on the ramp, or null for a state with no people read. */
  shadeOf: Partial<Record<Uf, number | null>>;
  /** Each band of the legend, with its ends and its shade. */
  legend: { from: number | null; to: number | null; shade: number }[];
  /** Whether a state has no people read, which the legend says in grey. */
  someUnestimated: boolean;
  /** The states of the most and of the fewest lawyers per person, when they differ. */
  extremes: { top: RadarRow; bottom: RadarRow } | null;
}

/**
 * What the Radar draws of the states read (parity MK-067): the numbers of the chosen state or of the country, the table
 * of the 27 from the most lawyers per person, and the map in up to five bands of about as many states each, at round
 * tens, the darkest always the top band.
 */
export function radarView(read: RadarStates, uf: Uf | null): RadarView {
  const rows = statesByDensity(read.states);
  const values = rows.flatMap((row) => (row.per100k === null ? [] : [row.per100k]));
  const breaks = bandsOf(values, RADAR_SHADES, 10);
  const bands = breaks.length + 1;
  const shadeOfState: Partial<Record<Uf, number | null>> = {};
  for (const row of rows) {
    shadeOfState[row.uf] = row.per100k === null ? null : shadeOf(bandOf(row.per100k, breaks), bands, RADAR_SHADES);
  }
  const ranked = rows.filter((row) => row.per100k !== null);
  const top = ranked[0];
  const bottom = ranked[ranked.length - 1];
  return {
    totals: radarTotals(read.states, uf),
    rows,
    shadeOf: shadeOfState,
    legend:
      values.length === 0
        ? []
        : bandRanges(breaks).map((range, band) => ({ ...range, shade: shadeOf(band, bands, RADAR_SHADES) })),
    someUnestimated: rows.some((row) => row.per100k === null),
    extremes: top && bottom && top.uf !== bottom.uf ? { top, bottom } : null,
  };
}
