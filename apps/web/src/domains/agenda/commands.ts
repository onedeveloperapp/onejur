// What a person changes of their own Agenda (parity TR-044, TR-045): their e-mail of the morning, on or off, and their
// calendar link, made (shown this once) or ended; and the one click of the e-mail's own stop link, by the server's own
// role with the token. Each through its database function, which checks who may and keeps it on the record.
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { asServer } from "../../infra/db.ts";

export const setMorningEmail = action(z.object({ on: z.boolean() }), async (input, { tx }) => {
  await tx`select api.agenda_morning_email(${input.on})`;
  return { on: input.on };
});

/** The person's calendar link, or a new one: the token comes back this once, and the one before stops answering. */
export const startCalendarLink = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ token: string }[]>`select api.agenda_link_start() as token`;
  return { token: row!.token };
});

export const endCalendarLink = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.agenda_link_end()`;
  return { ended: true };
});

const TOKEN = /^[A-Za-z0-9_-]{24,64}$/u;

/** The e-mail's one-click stop: 'stopped', 'already', or null when the link does not open. */
export async function stopMorningEmail(token: string): Promise<"stopped" | "already" | null> {
  if (!TOKEN.test(token)) return null;
  return asServer(async (tx) => {
    const [row] = await tx<{ r: "stopped" | "already" | null }[]>`select api.morning_email_stop(${token}) as r`;
    return row?.r ?? null;
  });
}
