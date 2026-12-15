// What a person of the firm changes in its management (docs/PLANO.md F11): the closing goals, saved, archived with a
// reason and brought back by who manages them (TR-056); the person's own weekly summary turned on or off in the
// settings, or stopped in one click by the e-mail's own link (TR-080). Every write is one transaction through a
// command of api, which checks who may, records the act and answers its refusal as a code.
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { asServer } from "../../infra/db.ts";
import { archiveSchema, goalSchema } from "./views/metas.ts";

/** Creates a goal (no id) or changes one in force or to come: the period, the area and its kind of case, the target. */
export const saveClosingGoal = action(goalSchema, async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`
    select api.gestao_goal_save(${input.id}::uuid, ${input.startsOn}::date, ${input.endsOn}::date, ${input.area}::uuid,
      ${input.caseType}, ${input.target}) as id`;
  return { id: row?.id ?? null };
});

/** Archives a goal with its reason, or brings an archived one back. */
export const archiveClosingGoal = action(archiveSchema, async (input, { tx }) => {
  await tx`select api.gestao_goal_archive(${input.id}::uuid, ${input.archive}, ${input.reason})`;
  return {};
});

/** Turns the person's own weekly summary on or off (who decides for the firm). */
export const setWeeklyDigest = action(z.object({ on: z.boolean() }), async (input, { tx }) => {
  await tx`select api.weekly_digest_set(${input.on})`;
  return { on: input.on };
});

const TOKEN = /^[A-Za-z0-9_-]{24,64}$/u;

/** The one click of the summary's own link (RFC 8058, or its page): stops that summary and nothing else. */
export async function stopWeeklyDigest(token: string): Promise<"stopped" | "already" | null> {
  if (!TOKEN.test(token)) return null;
  return asServer(async (tx) => {
    const [row] = await tx<{ r: "stopped" | "already" | null }[]>`select api.weekly_digest_stop(${token}) as r`;
    return row?.r ?? null;
  });
}
