// What a court's system offers a lawyer under the firm's ways (parity TB-087): read by the setups' step, an island, and
// by the settings' card, a server page, so kept apart from both.
export type Way = "browser" | "extension" | "hand";

const AUTOMATED = ["browser", "extension"] as const;

/** The ways a system offers the person under the firm's: by hand always, the others where both allow them. */
export function offeredWays(system: { screenWays: readonly string[] }, firmWays: readonly Way[]): Way[] {
  return [...AUTOMATED.filter((way) => firmWays.includes(way) && system.screenWays.includes(way)), "hand"];
}

/**
 * The person's way for every system: the one most of their systems were saved with, by hand while none was. A system
 * that does not offer it takes the person's way there by hand.
 */
export function commonWay(systems: readonly { chosen: Way | null }[]): Way {
  const counts = new Map<Way, number>();
  for (const system of systems) if (system.chosen) counts.set(system.chosen, (counts.get(system.chosen) ?? 0) + 1);
  let best: Way = "hand";
  let most = 0;
  for (const way of [...AUTOMATED, "hand"] as const) {
    const count = counts.get(way) ?? 0;
    if (count > most) {
      best = way;
      most = count;
    }
  }
  return best;
}

/**
 * The way shown for a system: the one chosen for it alone, else the way for every system once the person changed it,
 * else the one saved, else the way for every system; never one the system or the firm no longer offers.
 */
export function shownWay(
  system: { screenWays: readonly string[]; chosen: Way | null },
  draft: Way | undefined,
  firmWays: readonly Way[],
  common: { way: Way; changed: boolean } = { way: "hand", changed: false },
): Way {
  const way = draft ?? (common.changed ? common.way : (system.chosen ?? common.way));
  return offeredWays(system, firmWays).includes(way) ? way : "hand";
}
