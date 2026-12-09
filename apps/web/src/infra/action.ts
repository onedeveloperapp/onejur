// Every write is a server action made by action(schema, handler) (docs/PLANO.md 4.3): the session, the firm, the
// validation by the zod schema declared once for the form, the action and the column, one transaction through the db
// module, and an envelope with a code (never a sentence) and the marks that moved. A read is never a server action.
import type { TransactionSql } from "postgres";
import type { z } from "zod";
import { DatabaseRefusal, write, type Viewer } from "./db.ts";
import { currentClaims } from "./session.ts";

export type Envelope<T> =
  { ok: true; data: T; marks: Record<string, number> } | { ok: false; code: string; fields?: Record<string, string> };

export interface ActionContext {
  tx: TransactionSql;
  viewer: Viewer;
}

/** The code of a refusal: our own codes and SQLSTATEs pass; anything else is a generic failure, with no message. */
export function refusalCode(error: unknown): string {
  if (error instanceof DatabaseRefusal) return error.code;
  const raw = error as { code?: unknown; message?: unknown } | null;
  if (typeof raw?.code === "string" && /^[0-9A-Z]{5}$/u.test(raw.code)) {
    // A function raises its own code as the message with an SQLSTATE: the message is the code.
    if (typeof raw.message === "string" && /^[a-z][a-z0-9_]{2,63}$/u.test(raw.message)) return raw.message;
    return `sql_${raw.code}`;
  }
  return "failed";
}

export function action<S extends z.ZodType, R>(
  schema: S,
  handler: (input: z.infer<S>, context: ActionContext) => Promise<R>,
): (input: unknown) => Promise<Envelope<R>> {
  return async (input) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.code;
      return { ok: false, code: "invalid", fields };
    }
    const claims = await currentClaims();
    if (!claims) return { ok: false, code: "no_session" };
    try {
      const { result, marks } = await write(claims, (tx, viewer) => handler(parsed.data, { tx, viewer }));
      return { ok: true, data: result, marks };
    } catch (error) {
      return { ok: false, code: refusalCode(error) };
    }
  };
}
