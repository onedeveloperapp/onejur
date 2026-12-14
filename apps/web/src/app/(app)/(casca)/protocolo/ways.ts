// What a court's system offers a lawyer under the firm's ways (parity TB-087): read by the setups' step, an island, and
// by the settings' card, a server page, so kept apart from both.
export type Way = "browser" | "extension" | "hand";

const AUTOMATED = ["browser", "extension"] as const;

/** The ways a system offers the person under the firm's: by hand always, the others where both allow them. */
export function offeredWays(system: { screenWays: readonly string[] }, firmWays: readonly Way[]): Way[] {
  return [...AUTOMATED.filter((way) => firmWays.includes(way) && system.screenWays.includes(way)), "hand"];
}

/** The way shown for a system: the one being chosen, else the one saved, else by hand; never one no longer offered. */
export function shownWay(
  system: { screenWays: readonly string[]; chosen: Way | null },
  draft: Way | undefined,
  firmWays: readonly Way[],
): Way {
  const way = draft ?? system.chosen ?? "hand";
  return offeredWays(system, firmWays).includes(way) ? way : "hand";
}
