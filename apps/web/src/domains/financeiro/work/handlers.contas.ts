// The handlers of the books' part "contas" (docs/PLANO.md 4.5, F10): joined by handlers.ts. The reminders of payment
// of a bill at their instant, and OneJur's series of the bills it sees every month.
import type { Handler } from "../../../infra/worker/types.ts";
import { billReminder } from "./contas-lembrete.ts";
import { series } from "./contas-series.ts";

export const handlers: Record<string, Handler> = {
  "fin.bill_reminder": billReminder,
  "fin.series": series,
};
