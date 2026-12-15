// A bill's reminders of payment at their instant (fin.bill_reminder; FI-035 to FI-038): the rule cobranca-v1 says
// which step the bill owes now and the day of the next, from what the database keeps; the words come from the catalog,
// in the firm's name; the database checks the step again (the client's WhatsApp, SAIR, the official number, the hours
// and the day's ceiling of the notices), keeps it once and writes the message to the outbox, or tells who decides for
// the firm at the end of the ladder.
import { COBRANCA_RULE, reminderPlan, type KeptStep, type ReminderStep } from "@onejur/rules/cobranca";
import type { Handler } from "../../../infra/worker/types.ts";
import { reminderBody, type ReminderFacts } from "../views/contas-lembrete.ts";

interface ReminderTarget {
  org_id: string;
  today: string;
  on: boolean;
  bill: {
    direction: "pay" | "receive";
    status: string;
    due_on: string;
    rest_cents: number | string;
    off: boolean;
    description: string | null;
    series_index: number | null;
    series_total: number | null;
    pay_link: string | null;
  };
  steps: { step: ReminderStep; state: KeptStep["state"]; reason: string | null; at: string }[];
  firm: string | null;
  pay: ReminderFacts["pay"];
  client: { person_id: string; first_name: string | null } | null;
}

export const billReminder: Handler = async (ctx) => {
  const [row] = await ctx.sql<{ t: ReminderTarget | null }[]>`
    select worker.bill_reminder_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const today = String(target.today).slice(0, 10);
  const restCents = Number(target.bill.rest_cents);
  const plan = reminderPlan(
    {
      direction: target.bill.direction,
      status: target.bill.status,
      dueOn: String(target.bill.due_on).slice(0, 10),
      restCents,
      off: target.bill.off,
    },
    target.steps,
    today,
    target.on,
  );
  const body =
    plan.now === "before" || plan.now === "due"
      ? reminderBody({
          firm: target.firm ?? "",
          firstName: target.client?.first_name ?? null,
          description: target.bill.description,
          seriesIndex: target.bill.series_index,
          seriesTotal: target.bill.series_total,
          restCents,
          dueOn: String(target.bill.due_on).slice(0, 10),
          billLink: target.bill.pay_link,
          pay: target.pay,
        })
      : null;
  return async (tx) => {
    const [done] = await tx<{ r: string }[]>`
      select worker.bill_reminder_write(${ctx.job.key}::uuid, ${plan.now}, ${body}, ${plan.nextDay}::date,
                                        ${COBRANCA_RULE}) as r`;
    ctx.log("bill_reminder", { step: plan.now, result: done?.r ?? null });
  };
};
