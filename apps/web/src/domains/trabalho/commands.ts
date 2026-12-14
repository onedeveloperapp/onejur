// What a person of the firm changes on the day's screens (docs/PLANO.md F7): the estimates of OneJur's work, by who
// decides for the firm (TR-050).
import { z } from "zod";
import { action } from "../../infra/action.ts";

export const saveWorkEstimates = action(
  z.object({
    minutes: z.record(
      z
        .string()
        .regex(/^[a-z]+\.[a-z_]+$/u)
        .max(60),
      z.number().min(0).max(600).nullable(),
    ),
    setCost: z.boolean(),
    costCents: z.number().int().min(1).max(10_000_000).nullable(),
  }),
  async (input, { tx }) => {
    await tx`select api.work_estimates_save(${tx.json(input.minutes)}::jsonb, ${input.setCost}, ${input.costCents})`;
    return {};
  },
);

/** A person asks OneJur for the night's summary (TR-002): asked, or already in course. */
export const askNightSummary = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ r: "asked" | "in_course" }[]>`select api.night_summary_ask() as r`;
  return { outcome: row?.r ?? "asked" };
});
