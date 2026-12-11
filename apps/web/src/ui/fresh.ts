// What changed a moment ago (parity PL-025; ONE's canvas of 2026-11-10 and use-fresh.ts): after the page is read again,
// the parts whose state changed are marked for a few seconds, so the person sees where. Each part says its state as a
// short string under its own key; a part that only appeared or left is no change. Pure, so the rule is tested apart
// from the clock.

/** How long a change stays marked. */
export const FRESH_MS = 6_000;

/** The keys whose state differs between two readings, among those present in both. */
export function changedKeys(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): string[] {
  return Object.keys(after).filter((key) => key in before && before[key] !== after[key]);
}

/** What stays marked at `now`: each key with the instant it changed, kept while it is younger than FRESH_MS. */
export function stillFresh(
  marked: Readonly<Record<string, number>>,
  now: number,
  ms: number = FRESH_MS,
): Record<string, number> {
  return Object.fromEntries(Object.entries(marked).filter(([, at]) => now - at < ms));
}
