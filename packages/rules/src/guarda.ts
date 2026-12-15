/**
 * How long the books keep who a movement was of (`guarda-v1`; parity FI-013, FI-A20; D10, which the curator still
 * confirms).
 *
 * The fiscal record asks the books to keep each movement's value, day, account and category; who it was of and what
 * was written of it are a person's data, kept only while they serve. So, passed the years the setting says (6) from the
 * day of the movement itself (never from a client's last movement, and never longer for a minor), an entry forgets who
 * it was of, what was written of it and its case, and a line of a bank's statement forgets the bank's memo, the key
 * built from it and the name OneJur read in it. What the record needs stays.
 *
 * Pure: the database applies it in batches by the class `livros` of ops.retention_policies (worker.erase_books_identity),
 * forgetting a movement whose day is before `keptFrom(today, years)`.
 */

export const KEEP_RULE = "guarda-v1";

/** The years the books keep a movement whole when the setting says nothing (D10). */
export const KEEP_YEARS = 6;

/** What a movement forgets past its years, and what it keeps for the fiscal record. */
export const FORGOTTEN = {
  entry: ["counterparty", "description", "case_id"],
  line: ["memo", "line_key", "ai_counterparty"],
} as const;

export const KEPT = {
  entry: ["kind", "cents", "occurred_on", "competence_on", "account_id", "category_id", "cost_center_id"],
  line: ["cents", "posted_on", "account_id", "state", "entry_id"],
} as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

/**
 * The first day whose movements a day still keeps whole: the same day of the month, the years before (the 29th of
 * February of a year that has none is the 28th). A movement on an earlier day forgets who it was of.
 */
export function keptFrom(today: string, years: number = KEEP_YEARS): string {
  if (!DAY.test(today)) throw new Error("day");
  const whole = Math.max(1, Math.trunc(years));
  const year = Number(today.slice(0, 4)) - whole;
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${String(year).padStart(4, "0")}-${today.slice(5, 7)}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Whether a movement of a day forgets who it was of on another day. */
export function forgets(movementDay: string, today: string, years: number = KEEP_YEARS): boolean {
  if (!DAY.test(movementDay)) return false;
  return movementDay < keptFrom(today, years);
}
