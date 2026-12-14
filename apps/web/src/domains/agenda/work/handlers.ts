// The Agenda's handlers, by kind (docs/PLANO.md 4.5). Declared in kinds.ts.
import type { Handler } from "../../../infra/worker/types.ts";
import { digestFor, morningPhase, readAgendaItems } from "../views/agenda.ts";
import { say } from "../views/words.ts";

interface OwedFirm {
  org_id: string;
  people: { user_id: string; whole_firm: boolean }[] | null;
  items: unknown;
}

/** Firms read per round: each round reserves every person of them, so the next round reads the next firms. */
const FIRMS_PER_ROUND = 5;

// The e-mail of the morning (TR-044): in the window, each person owed the day's e-mail has their turn reserved with
// what the rule finds for them (nothing reserves the day as skipped); the e-mail itself goes by ops.email_send. Past
// the window, whoever is still owed the day is recorded as skipped.
const morningEmail: Handler = async ({ sql, signal, log }) => {
  const now = new Date();
  const { day, phase } = morningPhase(now);
  if (phase === "after") {
    const [row] = await sql<{ n: number }[]>`select worker.morning_email_skip(${day}::date) as n`;
    if (row?.n) log("morning_email_skipped", { day, people: row.n });
    return;
  }
  if (phase !== "window") return;
  const done = { queued: 0, nothing: 0 };
  for (let round = 0; round < 200 && !signal.aborted; round += 1) {
    const [row] = await sql<{ firms: OwedFirm[] }[]>`
      select worker.morning_email_owed(${day}::date, ${FIRMS_PER_ROUND}) as firms`;
    const firms = row?.firms ?? [];
    if (firms.length === 0) break;
    for (const firm of firms) {
      const items = readAgendaItems(firm.items);
      for (const person of firm.people ?? []) {
        if (signal.aborted) break;
        const digest = digestFor(items, { userId: person.user_id, wholeFirm: person.whole_firm }, day, now, say);
        const count = digest.today.length + digest.next.length;
        const [saved] = await sql<{ r: string }[]>`
          select worker.morning_email_reserve(${firm.org_id}::uuid, ${person.user_id}::uuid, ${day}::date, ${count}) as r`;
        if (saved?.r === "queued") done.queued += 1;
        else if (saved?.r === "nothing") done.nothing += 1;
      }
    }
  }
  if (done.queued || done.nothing) log("morning_email_reserved", { day, ...done });
};

export const handlers: Record<string, Handler> = {
  "work.morning_email": morningEmail,
};
